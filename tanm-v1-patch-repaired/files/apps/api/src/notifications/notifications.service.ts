import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { MailService } from '../mail/mail.service.js';
import { PrismaService } from '../prisma.service.js';

export interface NotifyInput {
  userId: string;
  type: string;
  title: string;
  body: string;
  linkUrl?: string;
  email?: boolean;
}

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  /** Creates an in-app notification and (optionally) emails the user. Best effort: never throws. */
  async notify(input: NotifyInput): Promise<void> {
    try {
      let emailStatus = 'NONE';
      if (input.email) {
        const user = await this.prisma.user.findUnique({ where: { id: input.userId }, select: { email: true } });
        emailStatus = user ? await this.mail.send({ to: user.email, subject: input.title, text: input.body }) : 'SKIPPED';
      }
      await this.prisma.notification.create({
        data: {
          userId: input.userId, type: input.type, title: input.title, body: input.body,
          linkUrl: input.linkUrl ?? null, emailStatus,
        },
      });
    } catch {
      /* notifications must never break the business operation that triggered them */
    }
  }

  /**
   * Creates the in-app notification INSIDE the caller's transaction (so it exists only if the business change commits).
   * Email, if requested, is recorded as PENDING and sent after commit by deliverEmails().
   */
  async createInTx(db: Prisma.TransactionClient, input: NotifyInput): Promise<string> {
    const row = await db.notification.create({
      data: {
        userId: input.userId, type: input.type, title: input.title, body: input.body,
        linkUrl: input.linkUrl ?? null, emailStatus: input.email ? 'PENDING' : 'NONE',
      },
      select: { id: true },
    });
    return row.id;
  }

  /** Sends emails for notifications created in a committed transaction. Safe to call repeatedly: only PENDING rows are sent. */
  async deliverEmails(ids: string[]): Promise<void> {
    for (const id of ids) {
      try {
        const n = await this.prisma.notification.findUnique({ where: { id }, select: { emailStatus: true, title: true, body: true, user: { select: { email: true } } } });
        if (!n || n.emailStatus !== 'PENDING') continue;
        const status = await this.mail.send({ to: n.user.email, subject: n.title, text: n.body });
        // SKIPPED (SMTP not configured) is final; FAILED stays retryable via retryPendingEmails().
        await this.prisma.notification.update({ where: { id }, data: { emailStatus: status === 'FAILED' ? 'PENDING' : status } });
      } catch {
        /* never let email delivery affect the committed business operation */
      }
    }
  }

  async retryPendingEmails(limit = 50): Promise<{ attempted: number }> {
    const rows = await this.prisma.notification.findMany({ where: { emailStatus: 'PENDING' }, orderBy: { createdAt: 'asc' }, take: limit, select: { id: true } });
    await this.deliverEmails(rows.map((r) => r.id));
    return { attempted: rows.length };
  }

  list(userId: string, unreadOnly = false) {
    return this.prisma.notification.findMany({
      where: { userId, ...(unreadOnly ? { readAt: null } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  unreadCount(userId: string) {
    return this.prisma.notification.count({ where: { userId, readAt: null } });
  }

  async markRead(userId: string, id: string) {
    const res = await this.prisma.notification.updateMany({ where: { id, userId, readAt: null }, data: { readAt: new Date() } });
    if (res.count === 0) {
      const exists = await this.prisma.notification.findFirst({ where: { id, userId }, select: { id: true } });
      if (!exists) throw new NotFoundException('Notification not found');
    }
    return { ok: true };
  }

  async markAllRead(userId: string) {
    await this.prisma.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });
    return { ok: true };
  }

  /** In-app broadcast to a defined audience. Email broadcast is intentionally not included in V1. */
  async broadcast(audience: 'ALL' | 'PARTNERS', title: string, body: string, linkUrl?: string) {
    const users = await this.prisma.user.findMany({
      where: { isActive: true, ...(audience === 'PARTNERS' ? { partner: { is: { status: 'ACTIVE' } } } : {}) },
      select: { id: true },
    });
    if (users.length) {
      await this.prisma.notification.createMany({
        data: users.map((u) => ({ userId: u.id, type: 'BROADCAST', title, body, linkUrl: linkUrl ?? null })),
      });
    }
    return { recipients: users.length };
  }
}
