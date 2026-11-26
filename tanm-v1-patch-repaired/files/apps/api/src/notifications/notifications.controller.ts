import { Body, Controller, ForbiddenException, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { PermissionsService } from '../auth/permissions.service.js';
import { PERMISSIONS } from '../common/constants.js';
import { CurrentUser } from '../common/current-user.decorator.js';
import type { AuthUser } from '../common/types.js';
import { AuditService } from '../audit/audit.service.js';
import { NotificationsService } from './notifications.service.js';

class BroadcastDto {
  @IsIn(['ALL', 'PARTNERS']) audience!: 'ALL' | 'PARTNERS';
  @IsString() @MaxLength(150) title!: string;
  @IsString() @MaxLength(2000) body!: string;
  /** Site-relative paths only (blocks javascript: and off-site links). */
  @IsOptional() @IsString() @MaxLength(300) @Matches(/^\/(?!\/)[^\s\\]*$/, { message: 'linkUrl must be a site path such as /events' }) linkUrl?: string;
}

@Controller()
export class NotificationsController {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    private readonly permissions: PermissionsService,
  ) {}

  @Get('notifications')
  @UseGuards(JwtAuthGuard)
  async list(@CurrentUser() user: AuthUser, @Query('unread') unread?: string) {
    const [items, unreadCount] = await Promise.all([
      this.notifications.list(user.userId, unread === 'true'),
      this.notifications.unreadCount(user.userId),
    ]);
    return { items, unreadCount };
  }

  @Post('notifications/read-all')
  @UseGuards(JwtAuthGuard)
  readAll(@CurrentUser() user: AuthUser) {
    return this.notifications.markAllRead(user.userId);
  }

  @Post('notifications/:id/read')
  @UseGuards(JwtAuthGuard)
  read(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.notifications.markRead(user.userId, id);
  }

  @Post('admin/notifications/retry-emails')
  @UseGuards(JwtAuthGuard)
  async retryEmails(@CurrentUser() user: AuthUser) {
    const { permissions } = await this.permissions.getAccess(user.userId);
    if (!permissions.includes(PERMISSIONS.COMMUNICATIONS_MANAGE)) throw new ForbiddenException('You do not have permission');
    return this.notifications.retryPendingEmails();
  }

  @Post('admin/notifications/broadcast')
  @UseGuards(JwtAuthGuard)
  async broadcast(@CurrentUser() user: AuthUser, @Body() dto: BroadcastDto) {
    // Communications Managers may message anyone; Partnership Officers may message partners only.
    const { permissions } = await this.permissions.getAccess(user.userId);
    const allowed =
      permissions.includes(PERMISSIONS.COMMUNICATIONS_MANAGE) ||
      (dto.audience === 'PARTNERS' && permissions.includes(PERMISSIONS.PARTNERS_MANAGE));
    if (!allowed) throw new ForbiddenException('You do not have permission to send this notification');
    const result = await this.notifications.broadcast(dto.audience, dto.title, dto.body, dto.linkUrl);
    await this.audit.record({
      actorId: user.userId, action: 'notification.broadcast', entityType: 'Notification',
      metadata: { audience: dto.audience, title: dto.title, recipients: result.recipients },
    });
    return result;
  }
}
