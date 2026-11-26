import { Module } from '@nestjs/common';
import { ContentController } from './content.controller.js';
import { ContentService } from './content.service.js';
import { SiteController } from './site.controller.js';

@Module({ controllers: [ContentController, SiteController], providers: [ContentService], exports: [ContentService] })
export class CmsModule {}
