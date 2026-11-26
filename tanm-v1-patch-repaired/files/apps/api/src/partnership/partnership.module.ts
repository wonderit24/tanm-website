import { Module } from '@nestjs/common';
import { PartnershipController } from './partnership.controller.js';
import { PartnershipService } from './partnership.service.js';

// PrismaService, AuditService and NotificationsService come from global modules.
@Module({
  controllers: [PartnershipController],
  providers: [PartnershipService],
  exports: [PartnershipService],
})
export class PartnershipModule {}
