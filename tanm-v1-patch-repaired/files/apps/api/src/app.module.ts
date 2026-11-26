import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuditModule } from './audit/audit.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CmsModule } from './cms/cms.module.js';
import { PrismaModule } from './common/prisma.module.js';
import { RateLimitGuard } from './common/rate-limit.guard.js';
import { EventsModule } from './events/events.module.js';
import { GivingModule } from './giving/giving.module.js';
import { MailModule } from './mail/mail.module.js';
import { MediaModule } from './media/media.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { PartnersModule } from './partners/partners.module.js';
import { PartnershipModule } from './partnership/partnership.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { SearchModule } from './search/search.module.js';
import { StorageModule } from './storage/storage.module.js';
import { UsersModule } from './users/users.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '../../.env',
    }),
    // global infrastructure
    PrismaModule,
    AuditModule,
    MailModule,
    StorageModule,
    NotificationsModule,
    // features
    AuthModule,
    UsersModule,
    PartnershipModule,
    PartnersModule,
    GivingModule,
    CmsModule,
    EventsModule,
    MediaModule,
    SearchModule,
    ReportsModule,
  ],
  controllers: [AppController],
  providers: [AppService, { provide: APP_GUARD, useClass: RateLimitGuard }],
})
export class AppModule {}
