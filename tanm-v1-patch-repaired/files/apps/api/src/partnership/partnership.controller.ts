import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsIn, IsOptional } from 'class-validator';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { PermissionsGuard } from '../auth/permissions.guard.js';
import { RequirePermissions } from '../auth/permissions.decorator.js';
import { PERMISSIONS } from '../common/constants.js';
import { PaginationQuery, pageArgs } from '../common/pagination.js';
import { RateLimit } from '../common/rate-limit.guard.js';
import { PartnershipService } from './partnership.service.js';
import { SubmitPartnershipApplicationDto } from './dto/submit-partnership-application.dto.js';
import { ReviewPartnershipApplicationDto } from './dto/review-partnership-application.dto.js';

interface AuthenticatedRequest extends Request {
  user: {
    userId: string;
    email: string;
  };
}

class ListApplicationsQuery extends PaginationQuery {
  @IsOptional()
  @IsIn(['SUBMITTED', 'UNDER_REVIEW', 'REQUIRES_INFORMATION', 'APPROVED', 'DECLINED'])
  status?: string;
}

@Controller('partnership/applications')
@UseGuards(JwtAuthGuard)
export class PartnershipController {
  constructor(
    private readonly partnershipService: PartnershipService,
  ) {}

  @Post()
  @RateLimit(5, 60)
  submit(
    @Req() request: AuthenticatedRequest,
    @Body() dto: SubmitPartnershipApplicationDto,
  ) {
    return this.partnershipService.submitApplication(
      request.user.userId,
      dto.motivation,
    );
  }

  @Get()
  findMyApplications(@Req() request: AuthenticatedRequest) {
    return this.partnershipService.findMyApplications(
      request.user.userId,
    );
  }

  @Get('all')
  @UseGuards(PermissionsGuard)
  @RequirePermissions(PERMISSIONS.PARTNERSHIP_VIEW)
  async listAll(@Query() q: ListApplicationsQuery) {
    const { skip, take, page, pageSize } = pageArgs(q);
    const result = await this.partnershipService.listApplications(q.status, skip, take);
    return { ...result, page, pageSize };
  }

  @Patch(':id/review')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('partnership.approve_application')
  review(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
    @Body() dto: ReviewPartnershipApplicationDto,
  ) {
    return this.partnershipService.reviewApplication(
      id,
      request.user.userId,
      dto.status,
      dto.reviewNotes,
    );
  }
}
