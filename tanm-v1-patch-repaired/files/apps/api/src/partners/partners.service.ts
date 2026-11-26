import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import { money } from '../common/money.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma.service.js';

export interface CommitmentInput {
  frequency: string;
  amount?: number | null;
  notes?: string | null;
}

@Injectable()
export class PartnersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Partner portal access requires an ACTIVE partner record (not merely an account or a donation). */
  async requireActivePartner(userId: string) {
    const partner = await this.prisma.partner.findUnique({ where: { userId } });
    if (!partner) throw new ForbiddenException('Partner access requires an approved partnership');
    if (partner.status !== 'ACTIVE') throw new ForbiddenException('Your partner account is not active');
    return partner;
  }

  async dashboard(userId: string) {
    const partner = await this.requireActivePartner(userId);
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const yearStart = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
    const verified = { donorUserId: userId, status: 'VERIFIED' };
    const [month, year, pending, recent, commitments, announcements] = await Promise.all([
      this.prisma.givingRecord.aggregate({ where: { ...verified, givenOn: { gte: monthStart } }, _sum: { amount: true } }),
      this.prisma.givingRecord.aggregate({ where: { ...verified, givenOn: { gte: yearStart } }, _sum: { amount: true } }),
      this.prisma.givingRecord.count({ where: { donorUserId: userId, status: { in: ['PENDING_VERIFICATION', 'CORRECTION_REQUESTED'] } } }),
      this.prisma.givingRecord.findMany({
        where: { donorUserId: userId }, orderBy: { givenOn: 'desc' }, take: 5,
        select: { id: true, amount: true, currency: true, givenOn: true, purpose: true, status: true, source: true, receipt: { select: { id: true, number: true } } },
      }),
      this.prisma.partnershipCommitment.findMany({ where: { partnerId: partner.id, isActive: true }, orderBy: { createdAt: 'desc' } }),
      this.prisma.announcement.findMany({ where: { status: 'PUBLISHED' }, orderBy: { publishedAt: 'desc' }, take: 3 }),
    ]);
    return {
      partner: { id: partner.id, status: partner.status, since: partner.createdAt },
      giving: { thisMonth: money(month._sum.amount), thisYear: money(year._sum.amount), pendingVerification: pending, currency: 'NGN' },
      recent, commitments, announcements,
    };
  }

  async listCommitments(userId: string) {
    const partner = await this.requireActivePartner(userId);
    return this.prisma.partnershipCommitment.findMany({ where: { partnerId: partner.id }, orderBy: { createdAt: 'desc' } });
  }

  /**
   * A commitment is a voluntary statement of intent. It is informational only: it never creates
   * an invoice, balance, arrears or any obligation record.
   */
  async createCommitment(userId: string, input: CommitmentInput) {
    const partner = await this.requireActivePartner(userId);
    this.assertAmount(input);
    const created = await this.prisma.partnershipCommitment.create({
      data: { partnerId: partner.id, frequency: input.frequency, amount: input.amount ?? null, notes: input.notes?.trim() || null },
    });
    await this.audit.record({ actorId: userId, action: 'partner.commitment_created', entityType: 'PartnershipCommitment', entityId: created.id, newState: created });
    return created;
  }

  async updateCommitment(userId: string, id: string, input: Partial<CommitmentInput> & { isActive?: boolean }) {
    const partner = await this.requireActivePartner(userId);
    const existing = await this.prisma.partnershipCommitment.findFirst({ where: { id, partnerId: partner.id } });
    if (!existing) throw new NotFoundException('Commitment not found');
    if (input.frequency || input.amount !== undefined) this.assertAmount({ frequency: input.frequency ?? existing.frequency, amount: input.amount });
    const updated = await this.prisma.partnershipCommitment.update({
      where: { id },
      data: {
        ...(input.frequency ? { frequency: input.frequency } : {}),
        ...(input.amount !== undefined ? { amount: input.amount } : {}),
        ...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });
    await this.audit.record({ actorId: userId, action: 'partner.commitment_updated', entityType: 'PartnershipCommitment', entityId: id, previousState: existing, newState: updated });
    return updated;
  }

  private assertAmount(input: CommitmentInput) {
    if (input.amount !== undefined && input.amount !== null && (input.amount <= 0 || input.amount > 100_000_000)) {
      throw new BadRequestException('Amount must be greater than zero');
    }
  }

  // ---- administration ----

  async adminList(search: string | undefined, status: string | undefined, skip: number, take: number) {
    const where = {
      ...(status ? { status } : {}),
      ...(search
        ? { user: { OR: [
            { email: { contains: search, mode: 'insensitive' as const } },
            { firstName: { contains: search, mode: 'insensitive' as const } },
            { lastName: { contains: search, mode: 'insensitive' as const } },
          ] } }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.partner.findMany({
        where, skip, take, orderBy: { createdAt: 'desc' },
        select: {
          id: true, status: true, createdAt: true,
          user: { select: { id: true, email: true, firstName: true, lastName: true, phone: true } },
          commitments: { where: { isActive: true }, select: { id: true, frequency: true, amount: true } },
        },
      }),
      this.prisma.partner.count({ where }),
    ]);
    return { items, total };
  }

  async setStatus(actorId: string, partnerId: string, status: 'ACTIVE' | 'SUSPENDED', reason?: string) {
    const partner = await this.prisma.partner.findUnique({ where: { id: partnerId } });
    if (!partner) throw new NotFoundException('Partner not found');
    if (partner.status === status) return partner;
    const { updated, notificationId } = await this.prisma.$transaction(async (db) => {
      const updated = await db.partner.update({ where: { id: partnerId }, data: { status } });
      await this.audit.recordTx(db, {
        actorId, action: status === 'SUSPENDED' ? 'partner.suspended' : 'partner.reactivated',
        entityType: 'Partner', entityId: partnerId, previousState: { status: partner.status }, newState: { status }, metadata: { reason },
      });
      const notificationId = await this.notifications.createInTx(db, {
        userId: partner.userId, type: 'PARTNERSHIP', title: 'Partner account update',
        body: status === 'SUSPENDED' ? 'Your partner portal access has been paused. Please contact TANM.' : 'Your partner portal access has been restored.',
      });
      return { updated, notificationId };
    });
    await this.notifications.deliverEmails([notificationId]);
    return updated;
  }
}
