import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { Equals, IsEmail, IsOptional, IsString, MaxLength } from 'class-validator';
import { AuditService } from '../audit/audit.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { PermissionsGuard } from '../auth/permissions.guard.js';
import { RequirePermissions } from '../auth/permissions.decorator.js';
import { EVENT_PUBLIC_STATUSES, PERMISSIONS } from '../common/constants.js';
import { CurrentUser } from '../common/current-user.decorator.js';
import { PaginationQuery, pageArgs } from '../common/pagination.js';
import { RateLimit } from '../common/rate-limit.guard.js';
import type { AuthUser } from '../common/types.js';
import { PrismaService } from '../prisma.service.js';

/** Settings that the public site may read. Everything else stays admin-only. */
export const PUBLIC_SETTING_KEYS = ['navigation', 'footer', 'contact_info', 'social_links', 'site_identity', 'giving_info'];

class ContactDto {
  @IsString() @MaxLength(120) name!: string;
  @IsEmail() @MaxLength(254) email!: string;
  @IsOptional() @IsString() @MaxLength(150) subject?: string;
  @IsString() @MaxLength(3000) message!: string;
  /** Honeypot: real users never fill this in. */
  @IsOptional() @IsString() @MaxLength(200) website?: string;
}

class ContactListQuery extends PaginationQuery {
  @IsOptional() @IsString() status?: string;
}

class HandledDto {
  @Equals('HANDLED') status!: 'HANDLED';
}

@Controller()
export class SiteController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** One round-trip bundle for the home page. */
  @Get('site/home')
  async home() {
    const now = new Date();
    const [sections, events, media, announcements, ministries, testimonies] = await Promise.all([
      this.prisma.contentSection.findMany({ where: { pageKey: 'home', isVisible: true }, orderBy: { sortOrder: 'asc' } }),
      this.prisma.event.findMany({
        where: { status: { in: EVENT_PUBLIC_STATUSES.filter((s) => s !== 'COMPLETED') }, startsAt: { gte: now } },
        orderBy: { startsAt: 'asc' }, take: 3,
        select: { id: true, slug: true, title: true, startsAt: true, location: true, imageUrl: true, status: true },
      }),
      this.prisma.mediaItem.findMany({
        where: { status: 'PUBLISHED' }, orderBy: { publishedAt: 'desc' }, take: 3,
        select: { id: true, slug: true, title: true, type: true, speaker: true, publishedAt: true, thumbnailAssetId: true },
      }),
      this.prisma.announcement.findMany({
        where: { status: 'PUBLISHED', AND: [{ OR: [{ startsOn: null }, { startsOn: { lte: now } }] }, { OR: [{ endsOn: null }, { endsOn: { gte: now } }] }] },
        orderBy: [{ isImportant: 'desc' }, { publishedAt: 'desc' }], take: 3,
      }),
      this.prisma.ministry.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' }, take: 6, select: { id: true, slug: true, name: true, summary: true, imageUrl: true } }),
      this.prisma.testimony.findMany({ where: { status: 'PUBLISHED' }, orderBy: { publishedAt: 'desc' }, take: 3, select: { id: true, slug: true, title: true, authorName: true, body: true } }),
    ]);
    return { sections, events, media, announcements, ministries, testimonies };
  }

  @Get('site/settings/:key')
  async setting(@Param('key') key: string) {
    if (!PUBLIC_SETTING_KEYS.includes(key)) throw new NotFoundException('Not found');
    const row = await this.prisma.siteSetting.findUnique({ where: { key } });
    return { key, value: row?.value ?? null };
  }

  @Get('admin/settings')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  allSettings() {
    return this.prisma.siteSetting.findMany({ orderBy: { key: 'asc' } });
  }

  @Put('admin/settings/:key')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  async saveSetting(@CurrentUser() user: AuthUser, @Param('key') key: string, @Body() body: { value?: unknown }) {
    if (!/^[a-z_]{2,40}$/.test(key)) throw new BadRequestException('Invalid setting key');
    if (body?.value === undefined || body.value === null || JSON.stringify(body.value).length > 30_000) throw new BadRequestException('Invalid value');
    // Settings include the bank details donors are told to pay into, so the change and its audit entry are atomic.
    return this.prisma.$transaction(async (db) => {
      const previous = await db.siteSetting.findUnique({ where: { key } });
      const saved = await db.siteSetting.upsert({
        where: { key }, create: { key, value: body.value as never }, update: { value: body.value as never },
      });
      await this.audit.recordTx(db, { actorId: user.userId, action: 'settings.updated', entityType: 'SiteSetting', entityId: key, previousState: previous?.value, newState: saved.value });
      return saved;
    });
  }

  @Post('contact')
  @RateLimit(5, 300)
  async contact(@Body() dto: ContactDto) {
    if (dto.website) return { ok: true }; // honeypot tripped: pretend success, store nothing
    await this.prisma.contactMessage.create({
      data: { name: dto.name.trim(), email: dto.email.trim().toLowerCase(), subject: dto.subject?.trim() || null, message: dto.message.trim() },
    });
    return { ok: true };
  }

  @Get('admin/contact')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.COMMUNICATIONS_MANAGE)
  async contactList(@Query() q: ContactListQuery) {
    const { skip, take, page, pageSize } = pageArgs(q);
    const where = q.status ? { status: q.status } : {};
    const [items, total] = await Promise.all([
      this.prisma.contactMessage.findMany({ where, skip, take, orderBy: { createdAt: 'desc' } }),
      this.prisma.contactMessage.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }

  @Patch('admin/contact/:id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.COMMUNICATIONS_MANAGE)
  async markHandled(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: HandledDto) {
    const updated = await this.prisma.contactMessage.update({ where: { id }, data: { status: dto.status } });
    await this.audit.record({ actorId: user.userId, action: 'contact.handled', entityType: 'ContactMessage', entityId: id });
    return updated;
  }
}
