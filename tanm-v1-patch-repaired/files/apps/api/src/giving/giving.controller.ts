import { Body, Controller, Get, Headers, HttpCode, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Matches } from 'class-validator';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { PermissionsGuard } from '../auth/permissions.guard.js';
import { RequirePermissions } from '../auth/permissions.decorator.js';
import { PERMISSIONS } from '../common/constants.js';
import { CurrentUser } from '../common/current-user.decorator.js';
import { OptionalJwtAuthGuard } from '../common/optional-jwt-auth.guard.js';
import { pageArgs } from '../common/pagination.js';
import { RateLimit } from '../common/rate-limit.guard.js';
import type { AuthUser, RawBodyRequest } from '../common/types.js';
import {
  AdminGivingQuery, CorrectGivingDto, CreateIntentDto, ManualGivingDto, MyGivingQuery, ReviewGivingDto,
} from './dto/giving.dto.js';
import { GivingService } from './giving.service.js';

class YearQuery {
  @Matches(/^\d{4}$/) year!: string;
}

@Controller()
export class GivingController {
  constructor(private readonly giving: GivingService) {}

  // ---- public / donor ----

  @Post('giving/intents')
  @UseGuards(OptionalJwtAuthGuard)
  @RateLimit(10, 60)
  startOnline(@CurrentUser() user: AuthUser | null, @Body() dto: CreateIntentDto) {
    return this.giving.startOnlineGift(user, dto);
  }

  @Get('giving/verify/:reference')
  @RateLimit(30, 60)
  confirm(@Param('reference') reference: string) {
    return this.giving.confirmByReference(reference);
  }

  @Post('giving/manual')
  @UseGuards(JwtAuthGuard)
  @RateLimit(20, 60)
  submitManual(@CurrentUser() user: AuthUser, @Body() dto: ManualGivingDto) {
    return this.giving.submitManual(user, dto);
  }

  @Patch('giving/manual/:id')
  @UseGuards(JwtAuthGuard)
  resubmit(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: ManualGivingDto) {
    return this.giving.resubmitManual(user, id, dto);
  }

  @Get('giving/mine')
  @UseGuards(JwtAuthGuard)
  mine(@CurrentUser() user: AuthUser, @Query() q: MyGivingQuery) {
    return this.giving.myRecords(user.userId, q.status, q.year);
  }

  @Get('giving/mine/statement')
  @UseGuards(JwtAuthGuard)
  statement(@CurrentUser() user: AuthUser, @Query() q: YearQuery) {
    return this.giving.statement(user.userId, Number(q.year));
  }

  @Get('giving/mine/:id/receipt')
  @UseGuards(JwtAuthGuard)
  receipt(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.giving.receiptForUser(user.userId, id);
  }

  // ---- provider webhook (authenticated by signature, not by JWT) ----

  @Post('payments/webhooks/paystack')
  @HttpCode(200)
  @RateLimit(300, 60)
  webhook(@Req() req: Request, @Headers('x-paystack-signature') signature?: string) {
    return this.giving.handleWebhook((req as RawBodyRequest).rawBody, signature);
  }

  // ---- finance administration ----

  @Get('admin/giving/records')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.FINANCE_VIEW_GIVING)
  async adminList(@Query() q: AdminGivingQuery) {
    const { skip, take, page, pageSize } = pageArgs(q);
    const r = await this.giving.adminList(q, skip, take);
    return { ...r, page, pageSize };
  }

  @Get('admin/giving/transactions')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.FINANCE_VIEW_TRANSACTIONS)
  async transactions(@Query() q: AdminGivingQuery) {
    const { skip, take, page, pageSize } = pageArgs(q);
    const r = await this.giving.adminTransactions(skip, take, q.status);
    return { ...r, page, pageSize };
  }

  @Get('admin/giving/records/:id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.FINANCE_VIEW_GIVING)
  adminGet(@Param('id') id: string) {
    return this.giving.adminGet(id);
  }

  @Patch('admin/giving/records/:id/review')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.FINANCE_VERIFY_GIVING)
  review(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: ReviewGivingDto) {
    return this.giving.review(user.userId, id, dto.action, dto.notes);
  }

  @Patch('admin/giving/records/:id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.FINANCE_CORRECT_GIVING)
  correct(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: CorrectGivingDto) {
    return this.giving.correct(user.userId, id, dto);
  }
}
