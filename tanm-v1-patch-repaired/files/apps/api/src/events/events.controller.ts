import { Body, Controller, Delete, Get, Header, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { IsBoolean } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { PermissionsGuard } from '../auth/permissions.guard.js';
import { RequirePermissions } from '../auth/permissions.decorator.js';
import { PERMISSIONS } from '../common/constants.js';
import { CurrentUser } from '../common/current-user.decorator.js';
import { PaginationQuery, pageArgs } from '../common/pagination.js';
import { RateLimit } from '../common/rate-limit.guard.js';
import type { AuthUser } from '../common/types.js';
import { EventsService } from './events.service.js';

class AttendanceDto {
  @IsBoolean() attended!: boolean;
}

@Controller()
@UseGuards(JwtAuthGuard)
export class EventsController {
  constructor(private readonly events: EventsService) {}

  @Get('events/registrations/mine')
  mine(@CurrentUser() user: AuthUser) {
    return this.events.myRegistrations(user.userId);
  }

  @Post('events/:id/register')
  @RateLimit(20, 60)
  register(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.events.register(user.userId, id);
  }

  @Delete('events/:id/register')
  cancel(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.events.cancel(user.userId, id);
  }

  @Get('admin/events/:id/registrations')
  @UseGuards(PermissionsGuard)
  @RequirePermissions(PERMISSIONS.EVENTS_VIEW_REGISTRATIONS)
  async registrations(@Param('id') id: string, @Query() q: PaginationQuery) {
    const { skip, take, page, pageSize } = pageArgs({ page: q.page, pageSize: q.pageSize ?? 100 });
    return { ...(await this.events.adminRegistrations(id, skip, take)), page, pageSize };
  }

  @Post('admin/events/:id/remind')
  @UseGuards(PermissionsGuard)
  @RequirePermissions(PERMISSIONS.EVENTS_MANAGE)
  @RateLimit(5, 60)
  remind(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.events.remindRegistrants(user.userId, id);
  }

  @Get('admin/events/:id/registrations.csv')
  @UseGuards(PermissionsGuard)
  @RequirePermissions(PERMISSIONS.EVENTS_VIEW_REGISTRATIONS)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="registrations.csv"')
  csv(@Param('id') id: string) {
    return this.events.exportCsv(id);
  }

  @Patch('admin/events/registrations/:registrationId')
  @UseGuards(PermissionsGuard)
  @RequirePermissions(PERMISSIONS.EVENTS_MANAGE)
  attendance(@CurrentUser() user: AuthUser, @Param('registrationId') rid: string, @Body() dto: AttendanceDto) {
    return this.events.markAttendance(user.userId, rid, dto.attended);
  }
}
