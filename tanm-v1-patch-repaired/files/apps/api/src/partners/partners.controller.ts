import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { PermissionsGuard } from '../auth/permissions.guard.js';
import { RequirePermissions } from '../auth/permissions.decorator.js';
import { COMMITMENT_FREQUENCIES, PERMISSIONS } from '../common/constants.js';
import { CurrentUser } from '../common/current-user.decorator.js';
import { PaginationQuery, pageArgs } from '../common/pagination.js';
import type { AuthUser } from '../common/types.js';
import { PartnersService } from './partners.service.js';

class CreateCommitmentDto {
  @IsIn(COMMITMENT_FREQUENCIES) frequency!: string;
  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) @Max(100_000_000) amount?: number;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
}

class UpdateCommitmentDto {
  @IsOptional() @IsIn(COMMITMENT_FREQUENCIES) frequency?: string;
  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) @Max(100_000_000) amount?: number;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

class AdminPartnersQuery extends PaginationQuery {
  @IsOptional() @IsString() @MaxLength(100) search?: string;
  @IsOptional() @IsIn(['ACTIVE', 'SUSPENDED']) status?: string;
}

class SetStatusDto {
  @IsIn(['ACTIVE', 'SUSPENDED']) status!: 'ACTIVE' | 'SUSPENDED';
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

@Controller()
@UseGuards(JwtAuthGuard)
export class PartnersController {
  constructor(private readonly partners: PartnersService) {}

  @Get('partner/dashboard')
  dashboard(@CurrentUser() user: AuthUser) {
    return this.partners.dashboard(user.userId);
  }

  @Get('partner/commitments')
  commitments(@CurrentUser() user: AuthUser) {
    return this.partners.listCommitments(user.userId);
  }

  @Post('partner/commitments')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateCommitmentDto) {
    return this.partners.createCommitment(user.userId, dto);
  }

  @Patch('partner/commitments/:id')
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateCommitmentDto) {
    return this.partners.updateCommitment(user.userId, id, dto);
  }

  @Get('admin/partners')
  @UseGuards(PermissionsGuard)
  @RequirePermissions(PERMISSIONS.PARTNERSHIP_VIEW)
  async adminList(@Query() q: AdminPartnersQuery) {
    const { skip, take, page, pageSize } = pageArgs(q);
    const r = await this.partners.adminList(q.search, q.status, skip, take);
    return { ...r, page, pageSize };
  }

  @Patch('admin/partners/:id/status')
  @UseGuards(PermissionsGuard)
  @RequirePermissions(PERMISSIONS.PARTNERS_MANAGE)
  setStatus(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: SetStatusDto) {
    return this.partners.setStatus(user.userId, id, dto.status, dto.reason);
  }
}
