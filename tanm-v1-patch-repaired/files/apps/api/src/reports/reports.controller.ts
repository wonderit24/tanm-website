import { Controller, ForbiddenException, Get, Header, Query, UseGuards } from '@nestjs/common';
import { IsDateString, IsOptional } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { PermissionsGuard } from '../auth/permissions.guard.js';
import { RequirePermissions } from '../auth/permissions.decorator.js';
import { PermissionsService } from '../auth/permissions.service.js';
import { PERMISSIONS } from '../common/constants.js';
import { CurrentUser } from '../common/current-user.decorator.js';
import { money } from '../common/money.js';
import type { AuthUser } from '../common/types.js';
import { PrismaService } from '../prisma.service.js';

class RangeQuery {
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
}

const csvCell = (v: unknown) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

@Controller('admin')
@UseGuards(JwtAuthGuard)
export class ReportsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionsService,
  ) {}

  /** Dashboard shows only the sections the signed-in staff member is permitted to see. */
  @Get('dashboard')
  async dashboard(@CurrentUser() user: AuthUser) {
    const { roles, permissions } = await this.permissions.getAccess(user.userId);
    if (!permissions.length) throw new ForbiddenException('No administrative access');
    const has = (p: string) => permissions.includes(p);
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const out: Record<string, unknown> = { roles, permissions };

    if (has(PERMISSIONS.PARTNERSHIP_VIEW)) {
      const [pendingApplications, activePartners] = await Promise.all([
        this.prisma.partnershipApplication.count({ where: { status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'REQUIRES_INFORMATION'] } } }),
        this.prisma.partner.count({ where: { status: 'ACTIVE' } }),
      ]);
      out.partnership = { pendingApplications, activePartners };
    }
    if (has(PERMISSIONS.FINANCE_VIEW_GIVING)) {
      const [pendingVerification, month, flagged] = await Promise.all([
        this.prisma.givingRecord.count({ where: { status: 'PENDING_VERIFICATION' } }),
        this.prisma.givingRecord.aggregate({ where: { status: 'VERIFIED', givenOn: { gte: monthStart } }, _sum: { amount: true }, _count: true }),
        this.prisma.paymentTransaction.count({ where: { status: 'FLAGGED' } }),
      ]);
      out.finance = { pendingVerification, verifiedThisMonth: money(month._sum.amount), verifiedCountThisMonth: month._count, flaggedTransactions: flagged, currency: 'NGN' };
    }
    if (has(PERMISSIONS.EVENTS_MANAGE) || has(PERMISSIONS.EVENTS_VIEW_REGISTRATIONS)) {
      const in30 = new Date(now.getTime() + 30 * 86_400_000);
      const [upcoming, registrations] = await Promise.all([
        this.prisma.event.count({ where: { startsAt: { gte: now }, status: { in: ['PUBLISHED', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED'] } } }),
        this.prisma.eventRegistration.count({ where: { status: { in: ['REGISTERED', 'ATTENDED'] }, event: { startsAt: { gte: now, lte: in30 } } } }),
      ]);
      out.events = { upcoming, registrationsNext30Days: registrations };
    }
    if (has(PERMISSIONS.CONTENT_MANAGE)) {
      const [media, resources, pages] = await Promise.all([
        this.prisma.mediaItem.count({ where: { status: { in: ['DRAFT', 'IN_REVIEW'] } } }),
        this.prisma.resource.count({ where: { status: { in: ['DRAFT', 'IN_REVIEW'] } } }),
        this.prisma.page.count({ where: { status: { in: ['DRAFT', 'IN_REVIEW'] } } }),
      ]);
      out.content = { unpublishedMedia: media, unpublishedResources: resources, unpublishedPages: pages };
    }
    if (has(PERMISSIONS.COMMUNICATIONS_MANAGE)) {
      out.communications = { newContactMessages: await this.prisma.contactMessage.count({ where: { status: 'NEW' } }) };
    }
    if (has(PERMISSIONS.USERS_VIEW)) {
      out.users = { total: await this.prisma.user.count(), active: await this.prisma.user.count({ where: { isActive: true } }) };
    }
    return out;
  }

  /** Giving report. Only VERIFIED records are counted. */
  @Get('reports/giving')
  @UseGuards(PermissionsGuard)
  @RequirePermissions(PERMISSIONS.FINANCE_VIEW_REPORTS)
  async giving(@Query() q: RangeQuery) {
    const where = {
      status: 'VERIFIED',
      ...(q.from || q.to ? { givenOn: { ...(q.from ? { gte: new Date(q.from) } : {}), ...(q.to ? { lte: new Date(q.to) } : {}) } } : {}),
    };
    const rows = await this.prisma.givingRecord.findMany({ where, select: { amount: true, givenOn: true, purpose: true, source: true } });
    const add = (m: Map<string, number>, k: string, kobo: number) => m.set(k, (m.get(k) ?? 0) + kobo);
    const byMonth = new Map<string, number>(), byPurpose = new Map<string, number>(), bySource = new Map<string, number>();
    let total = 0;
    for (const r of rows) {
      const kobo = Math.round(Number(r.amount.toString()) * 100);
      total += kobo;
      add(byMonth, r.givenOn.toISOString().slice(0, 7), kobo);
      add(byPurpose, r.purpose, kobo);
      add(bySource, r.source, kobo);
    }
    const fmt = (m: Map<string, number>) => [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, k]) => ({ key, total: (k / 100).toFixed(2) }));
    return { currency: 'NGN', count: rows.length, total: (total / 100).toFixed(2), byMonth: fmt(byMonth), byPurpose: fmt(byPurpose), bySource: fmt(bySource) };
  }

  @Get('reports/giving.csv')
  @UseGuards(PermissionsGuard)
  @RequirePermissions(PERMISSIONS.FINANCE_VIEW_REPORTS)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="verified-giving.csv"')
  async givingCsv(@Query() q: RangeQuery) {
    const rows = await this.prisma.givingRecord.findMany({
      where: {
        status: 'VERIFIED',
        ...(q.from || q.to ? { givenOn: { ...(q.from ? { gte: new Date(q.from) } : {}), ...(q.to ? { lte: new Date(q.to) } : {}) } } : {}),
      },
      orderBy: { givenOn: 'asc' },
      select: { givenOn: true, amount: true, currency: true, purpose: true, source: true, method: true, reference: true, receipt: { select: { number: true } }, donor: { select: { email: true } } },
    });
    const header = ['Date', 'Amount', 'Currency', 'Purpose', 'Source', 'Method', 'Reference', 'Receipt', 'Donor email'].join(',');
    const lines = rows.map((r) => [r.givenOn.toISOString().slice(0, 10), money(r.amount), r.currency, r.purpose, r.source, r.method, r.reference, r.receipt?.number, r.donor?.email].map(csvCell).join(','));
    return [header, ...lines].join('\n');
  }

  @Get('reports/partners')
  @UseGuards(PermissionsGuard)
  @RequirePermissions(PERMISSIONS.REPORTS_VIEW)
  async partners() {
    const [applicationsByStatus, partnersByStatus] = await Promise.all([
      this.prisma.partnershipApplication.groupBy({ by: ['status'], _count: true }),
      this.prisma.partner.groupBy({ by: ['status'], _count: true }),
    ]);
    return {
      applications: applicationsByStatus.map((r) => ({ status: r.status, count: r._count })),
      partners: partnersByStatus.map((r) => ({ status: r.status, count: r._count })),
    };
  }
}
