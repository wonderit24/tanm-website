import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma.service.js';

const ACTIVE = ['REGISTERED', 'ATTENDED'];

/** Registration rules: open + enabled, before the deadline, within capacity, one registration per person. */
export function assertCanRegister(
  event: { status: string; registrationEnabled: boolean; registrationDeadline: Date | null; startsAt: Date; endsAt: Date | null },
  activeCount: number,
  capacity: number | null,
  now = new Date(),
): void {
  if (!event.registrationEnabled || event.status !== 'REGISTRATION_OPEN') throw new BadRequestException('Registration is not open for this event');
  if (event.registrationDeadline && event.registrationDeadline < now) throw new BadRequestException('The registration deadline has passed');
  if ((event.endsAt ?? event.startsAt) < now) throw new BadRequestException('This event has already taken place');
  if (capacity !== null && activeCount >= capacity) throw new ConflictException('This event is full');
}

@Injectable()
export class EventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async register(userId: string, eventId: string) {
    const event = await this.prisma.event.findUnique({ where: { id: eventId } });
    if (!event) throw new NotFoundException('Event not found');
    const existing = await this.prisma.eventRegistration.findUnique({ where: { eventId_userId: { eventId, userId } } });
    if (existing && ACTIVE.includes(existing.status)) throw new ConflictException('You are already registered for this event');

    const count = await this.prisma.eventRegistration.count({ where: { eventId, status: { in: ACTIVE } } });
    assertCanRegister(event, count, event.capacity);

    const reg = existing
      ? await this.prisma.eventRegistration.update({ where: { id: existing.id }, data: { status: 'REGISTERED' } })
      : await this.prisma.eventRegistration.create({ data: { eventId, userId } });

    // Re-check after write: if concurrent registrations pushed us over capacity, roll this one back.
    if (event.capacity !== null) {
      const after = await this.prisma.eventRegistration.count({ where: { eventId, status: { in: ACTIVE } } });
      if (after > event.capacity) {
        await this.prisma.eventRegistration.update({ where: { id: reg.id }, data: { status: 'CANCELLED' } });
        throw new ConflictException('This event is full');
      }
    }
    await this.notifications.notify({
      userId, type: 'EVENT', title: `You're registered: ${event.title}`,
      body: `See you on ${event.startsAt.toUTCString()}${event.location ? ` at ${event.location}` : ''}.`,
      linkUrl: `/events/${event.slug}`, email: true,
    });
    return reg;
  }

  async cancel(userId: string, eventId: string) {
    const reg = await this.prisma.eventRegistration.findUnique({ where: { eventId_userId: { eventId, userId } } });
    if (!reg || reg.status !== 'REGISTERED') throw new NotFoundException('No active registration found');
    return this.prisma.eventRegistration.update({ where: { id: reg.id }, data: { status: 'CANCELLED' } });
  }

  myRegistrations(userId: string) {
    return this.prisma.eventRegistration.findMany({
      where: { userId, status: { in: ['REGISTERED', 'ATTENDED'] } },
      orderBy: { event: { startsAt: 'asc' } },
      select: { id: true, status: true, createdAt: true, event: { select: { id: true, slug: true, title: true, startsAt: true, location: true } } },
    });
  }

  async adminRegistrations(eventId: string, skip: number, take: number) {
    const event = await this.prisma.event.findUnique({ where: { id: eventId }, select: { id: true, title: true, capacity: true } });
    if (!event) throw new NotFoundException('Event not found');
    const where = { eventId };
    const [items, total, active] = await Promise.all([
      this.prisma.eventRegistration.findMany({
        where, skip, take, orderBy: { createdAt: 'asc' },
        select: { id: true, status: true, createdAt: true, user: { select: { id: true, email: true, firstName: true, lastName: true, phone: true } } },
      }),
      this.prisma.eventRegistration.count({ where }),
      this.prisma.eventRegistration.count({ where: { eventId, status: { in: ACTIVE } } }),
    ]);
    return { event, items, total, active };
  }

  async markAttendance(actorId: string, registrationId: string, attended: boolean) {
    const reg = await this.prisma.eventRegistration.findUnique({ where: { id: registrationId } });
    if (!reg) throw new NotFoundException('Registration not found');
    if (reg.status === 'CANCELLED') throw new BadRequestException('Cancelled registrations cannot be marked');
    const updated = await this.prisma.eventRegistration.update({ where: { id: registrationId }, data: { status: attended ? 'ATTENDED' : 'REGISTERED' } });
    await this.audit.record({ actorId, action: 'event.attendance_marked', entityType: 'EventRegistration', entityId: registrationId, newState: { status: updated.status } });
    return updated;
  }

  /** Manual event reminder to everyone currently registered (automatic scheduling is not part of this build). */
  async remindRegistrants(actorId: string, eventId: string) {
    const event = await this.prisma.event.findUnique({ where: { id: eventId } });
    if (!event) throw new NotFoundException('Event not found');
    if (event.startsAt < new Date()) throw new BadRequestException('This event has already started');
    if (!['PUBLISHED', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED'].includes(event.status)) {
      throw new BadRequestException('Reminders can only be sent for published events');
    }
    const regs = await this.prisma.eventRegistration.findMany({ where: { eventId, status: 'REGISTERED' }, select: { userId: true }, take: 2000 });
    for (const r of regs) {
      await this.notifications.notify({
        userId: r.userId, type: 'EVENT', title: `Reminder: ${event.title}`,
        body: `${event.title} starts on ${event.startsAt.toUTCString()}${event.location ? ` at ${event.location}` : ''}.`,
        linkUrl: `/events/${event.slug}`, email: true,
      });
    }
    await this.audit.record({ actorId, action: 'event.reminder_sent', entityType: 'Event', entityId: eventId, metadata: { recipients: regs.length } });
    return { recipients: regs.length };
  }

  async exportCsv(eventId: string): Promise<string> {
    const regs = await this.prisma.eventRegistration.findMany({
      where: { eventId }, orderBy: { createdAt: 'asc' },
      select: { status: true, createdAt: true, user: { select: { email: true, firstName: true, lastName: true, phone: true } } },
    });
    const esc = (v: unknown) => {
      let s = String(v ?? '');
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // neutralise spreadsheet formula injection
      return `"${s.replace(/"/g, '""')}"`;
    };
    const header = ['First name', 'Last name', 'Email', 'Phone', 'Status', 'Registered at'].join(',');
    const rows = regs.map((r) => [r.user.firstName, r.user.lastName, r.user.email, r.user.phone, r.status, r.createdAt.toISOString()].map(esc).join(','));
    return [header, ...rows].join('\n');
  }
}
