import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../common/current-user.decorator.js';
import { OptionalJwtAuthGuard } from '../common/optional-jwt-auth.guard.js';
import type { AuthUser } from '../common/types.js';
import { ContentService, getEntity, type ListQuery } from './content.service.js';

type Body_ = Record<string, unknown>;

/**
 * One controller serves every schema-driven content type (see content.config.ts).
 * Public reads use /content/...; staff writes use /admin/content/... and are permission-checked per type.
 */
@Controller()
export class ContentController {
  constructor(private readonly content: ContentService) {}

  // ---- public ----

  @Get('content/:entity')
  @UseGuards(OptionalJwtAuthGuard)
  listPublic(@Param('entity') entity: string, @Query() q: ListQuery, @CurrentUser() user: AuthUser | null) {
    return this.content.listPublic(getEntity(entity), q, { userId: user?.userId });
  }

  @Get('content/:entity/:key')
  @UseGuards(OptionalJwtAuthGuard)
  getPublic(@Param('entity') entity: string, @Param('key') key: string, @CurrentUser() user: AuthUser | null) {
    return this.content.getPublic(getEntity(entity), key, { userId: user?.userId });
  }

  // ---- staff ----

  @Get('admin/content/:entity')
  @UseGuards(JwtAuthGuard)
  listAdmin(@Param('entity') entity: string, @Query() q: ListQuery, @CurrentUser() user: AuthUser) {
    return this.content.listAdmin(getEntity(entity), user.userId, q);
  }

  @Get('admin/content/:entity/:id')
  @UseGuards(JwtAuthGuard)
  getAdmin(@Param('entity') entity: string, @Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.content.getAdmin(getEntity(entity), user.userId, id);
  }

  @Post('admin/content/:entity')
  @UseGuards(JwtAuthGuard)
  create(@Param('entity') entity: string, @Body() body: Body_, @CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.content.create(getEntity(entity), user.userId, body, req.ip);
  }

  @Patch('admin/content/:entity/:id')
  @UseGuards(JwtAuthGuard)
  update(@Param('entity') entity: string, @Param('id') id: string, @Body() body: Body_, @CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.content.update(getEntity(entity), user.userId, id, body, req.ip);
  }

  @Post('admin/content/:entity/:id/status')
  @UseGuards(JwtAuthGuard)
  transition(@Param('entity') entity: string, @Param('id') id: string, @Body() body: { status?: string }, @CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.content.transition(getEntity(entity), user.userId, id, String(body?.status ?? ''), req.ip);
  }

  @Delete('admin/content/:entity/:id')
  @UseGuards(JwtAuthGuard)
  remove(@Param('entity') entity: string, @Param('id') id: string, @CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.content.remove(getEntity(entity), user.userId, id, req.ip);
  }
}
