import {
  BadRequestException, Body, Controller, ForbiddenException, Get, NotFoundException, Param, Post,
  Res, StreamableFile, UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { AuditService } from '../audit/audit.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { PermissionsService } from '../auth/permissions.service.js';
import { PERMISSIONS } from '../common/constants.js';
import { CurrentUser } from '../common/current-user.decorator.js';
import { OptionalJwtAuthGuard } from '../common/optional-jwt-auth.guard.js';
import { RateLimit } from '../common/rate-limit.guard.js';
import type { AuthUser } from '../common/types.js';
import { PrismaService } from '../prisma.service.js';
import { StorageService, type UploadedFileLike } from '../storage/storage.service.js';

const MB = 1024 * 1024;
const MAX_STAFF_UPLOAD = 25 * MB; // larger media should be hosted externally (e.g. YouTube) and linked via externalUrl
const MAX_PROOF_UPLOAD = 5 * MB;
const STAFF_PERMS = [PERMISSIONS.CONTENT_MANAGE, PERMISSIONS.EVENTS_MANAGE, PERMISSIONS.CAMPAIGNS_MANAGE, PERMISSIONS.COMMUNICATIONS_MANAGE];

const safeName = (n: string) => n.replace(/[^\w.\- ]+/g, '_').slice(0, 120) || 'file';

@Controller()
export class UploadsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly permissions: PermissionsService,
    private readonly audit: AuditService,
  ) {}

  /** Staff upload for site content. Visibility PUBLIC (default) or PRIVATE (for members-only resources). */
  @Post('admin/uploads')
  @UseGuards(JwtAuthGuard)
  @RateLimit(30, 60)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_STAFF_UPLOAD, files: 1 } }))
  async staffUpload(@CurrentUser() user: AuthUser, @UploadedFile() file: UploadedFileLike | undefined, @Body() body: { visibility?: string }) {
    const { permissions } = await this.permissions.getAccess(user.userId);
    if (!STAFF_PERMS.some((p) => permissions.includes(p))) throw new ForbiddenException('You do not have permission to upload files');
    const visibility = body?.visibility === 'PRIVATE' ? 'PRIVATE' : 'PUBLIC';
    return this.saveAsset(user.userId, file, MAX_STAFF_UPLOAD, ['IMAGE', 'AUDIO', 'VIDEO', 'DOCUMENT'], visibility);
  }

  /** Donor proof-of-giving attachment. Always private; images or PDF only. */
  @Post('uploads/giving-proof')
  @UseGuards(JwtAuthGuard)
  @RateLimit(10, 60)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_PROOF_UPLOAD, files: 1 } }))
  async proofUpload(@CurrentUser() user: AuthUser, @UploadedFile() file: UploadedFileLike | undefined) {
    return this.saveAsset(user.userId, file, MAX_PROOF_UPLOAD, ['IMAGE', 'DOCUMENT'], 'PRIVATE');
  }

  private async saveAsset(userId: string, file: UploadedFileLike | undefined, max: number, kinds: string[], visibility: 'PUBLIC' | 'PRIVATE') {
    const rule = this.storage.validate(file, max, kinds);
    const key = await this.storage.save(file as UploadedFileLike, rule.ext);
    const asset = await this.prisma.mediaAsset.create({
      data: {
        storageKey: key, originalName: safeName((file as UploadedFileLike).originalname), mimeType: (file as UploadedFileLike).mimetype,
        sizeBytes: (file as UploadedFileLike).size, kind: rule.kind, visibility, uploadedById: userId,
      },
      select: { id: true, originalName: true, mimeType: true, kind: true, sizeBytes: true, visibility: true },
    });
    await this.audit.record({ actorId: userId, action: 'asset.uploaded', entityType: 'MediaAsset', entityId: asset.id, metadata: { kind: rule.kind, visibility } });
    return asset;
  }

  /** Serves a stored file. PUBLIC assets are open; PRIVATE assets need ownership or staff rights. */
  @Get('assets/:id')
  @UseGuards(OptionalJwtAuthGuard)
  async asset(@Param('id') id: string, @CurrentUser() user: AuthUser | null, @Res({ passthrough: true }) res: Response) {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id } });
    if (!asset) throw new NotFoundException('File not found');
    if (asset.visibility === 'PRIVATE') {
      if (!user) throw new ForbiddenException('Sign in to view this file');
      if (asset.uploadedById !== user.userId) {
        const { permissions } = await this.permissions.getAccess(user.userId);
        if (!permissions.includes(PERMISSIONS.FINANCE_VIEW_GIVING) && !permissions.includes(PERMISSIONS.CONTENT_MANAGE)) {
          throw new ForbiddenException('You do not have access to this file');
        }
      }
    }
    return this.stream(asset, res);
  }

  /** Resource downloads go through the resource's access rule (PUBLIC / REGISTERED / PARTNERS). */
  @Get('resources/:slug/file')
  @UseGuards(OptionalJwtAuthGuard)
  async resourceFile(@Param('slug') slug: string, @CurrentUser() user: AuthUser | null, @Res({ passthrough: true }) res: Response) {
    const resource = await this.prisma.resource.findFirst({ where: { slug, status: 'PUBLISHED' }, include: { fileAsset: true } });
    if (!resource?.fileAsset) throw new NotFoundException('File not found');
    if (resource.access !== 'PUBLIC') {
      if (!user) throw new ForbiddenException('Sign in to download this resource');
      if (resource.access === 'PARTNERS' || resource.access === 'STAFF') {
        const [partner, access] = await Promise.all([
          this.prisma.partner.findUnique({ where: { userId: user.userId }, select: { status: true } }),
          this.permissions.getAccess(user.userId),
        ]);
        if (resource.access === 'STAFF' && access.permissions.length === 0) {
          throw new ForbiddenException('This resource is for TANM staff');
        }
        if (resource.access === 'PARTNERS' && partner?.status !== 'ACTIVE' && !access.permissions.includes(PERMISSIONS.CONTENT_MANAGE)) {
          throw new ForbiddenException('This resource is for TANM partners');
        }
      }
    }
    return this.stream(resource.fileAsset, res);
  }

  private async stream(asset: { storageKey: string; mimeType: string; originalName: string; visibility: string }, res: Response) {
    const buffer = await this.storage.read(asset.storageKey);
    if (!buffer.length) throw new BadRequestException('File is empty');
    res.set({
      'Content-Type': asset.mimeType,
      'Content-Disposition': `inline; filename="${asset.originalName.replace(/"/g, '')}"`,
      'Cache-Control': asset.visibility === 'PUBLIC' ? 'public, max-age=3600' : 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(buffer);
  }
}
