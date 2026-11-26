import {
  BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import { PermissionsService } from '../auth/permissions.service.js';
import { PERMISSIONS } from '../common/constants.js';
import { uniqueSlug } from '../common/slug.util.js';
import { assertConsentForPublication, assertContentTransition } from '../common/workflow.js';
import { PrismaService } from '../prisma.service.js';
import { ENTITIES, EVENT_TRANSITIONS, type EntityConfig } from './content.config.js';
import { diffFields, validateFields } from './content.validate.js';

type Row = Record<string, unknown> & { id: string };
interface Delegate {
  findMany(args: unknown): Promise<Row[]>;
  findFirst(args: unknown): Promise<Row | null>;
  findUnique(args: unknown): Promise<Row | null>;
  count(args: unknown): Promise<number>;
  create(args: unknown): Promise<Row>;
  update(args: unknown): Promise<Row>;
  delete(args: unknown): Promise<Row>;
}

export interface Viewer { userId?: string }
export interface ListQuery { q?: string; page?: number; pageSize?: number; status?: string; when?: string; [k: string]: unknown }

const HAS_PUBLISHED_AT = new Set(['mediaItem', 'resource', 'testimony', 'page', 'announcement']);
const HAS_CREATED_BY = new Set(['event', 'mediaItem', 'resource']);
const HARD_DELETE_ALWAYS = new Set(['faq', 'leadershipMember', 'contentSection']);

export function getEntity(key: string): EntityConfig {
  const cfg = ENTITIES[key];
  if (!cfg) throw new NotFoundException('Unknown content type');
  return cfg;
}

@Injectable()
export class ContentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly permissions: PermissionsService,
  ) {}

  private d(model: string): Delegate {
    return (this.prisma as unknown as Record<string, Delegate>)[model];
  }

  async assertCan(userId: string, permission: string): Promise<void> {
    if (!(await this.permissions.hasPermission(userId, permission))) {
      throw new ForbiddenException('You do not have permission to perform this action');
    }
  }

  // ---------------------------------------------------------------- reads

  /**
   * Which resource access levels this viewer may read:
   * PUBLIC for everyone, REGISTERED once signed in, PARTNERS for active partners (and content staff),
   * STAFF for anyone holding an administrative permission.
   */
  private async accessLevels(viewer: Viewer): Promise<string[]> {
    const levels = ['PUBLIC'];
    if (!viewer.userId) return levels;
    levels.push('REGISTERED');
    const [partner, access] = await Promise.all([
      this.prisma.partner.findUnique({ where: { userId: viewer.userId }, select: { status: true } }),
      this.permissions.getAccess(viewer.userId),
    ]);
    if (partner?.status === 'ACTIVE' || access.permissions.includes(PERMISSIONS.CONTENT_MANAGE)) levels.push('PARTNERS');
    if (access.permissions.length > 0) levels.push('STAFF');
    return levels;
  }

  private async viewerCanAccess(access: string, viewer: Viewer): Promise<boolean> {
    return (await this.accessLevels(viewer)).includes(access);
  }

  private async shapePublic(cfg: EntityConfig, row: Row, viewer: Viewer): Promise<Row> {
    if (cfg.model !== 'resource') return row;
    const access = String(row.access ?? 'PUBLIC');
    if (await this.viewerCanAccess(access, viewer)) return row;
    // Locked: only the title (and that it is locked) is exposed so a visitor holding a direct link can be asked to sign in.
    return { ...row, body: null, summary: null, fileAsset: null, fileAssetId: null, locked: true };
  }

  async listPublic(cfg: EntityConfig, q: ListQuery, viewer: Viewer) {
    const pageSize = Math.min(Math.max(Number(q.pageSize) || 20, 1), 50);
    const page = Math.max(Number(q.page) || 1, 1);
    // Lists and search never reveal resources the viewer cannot open.
    const base: Record<string, unknown> =
      cfg.model === 'resource' ? { ...cfg.publicWhere, access: { in: await this.accessLevels(viewer) } } : cfg.publicWhere;
    const where = this.buildWhere(cfg, q, base, true);
    const delegate = this.d(cfg.model);
    const [rows, total] = await Promise.all([
      delegate.findMany({ where, orderBy: cfg.publicOrder, skip: (page - 1) * pageSize, take: pageSize, ...(cfg.include ? { include: cfg.include } : {}) }),
      delegate.count({ where }),
    ]);
    const items = await Promise.all(rows.map((r) => this.shapePublic(cfg, r, viewer)));
    return { items, total, page, pageSize };
  }

  async getPublic(cfg: EntityConfig, key: string, viewer: Viewer) {
    const where = { ...cfg.publicWhere, ...(cfg.slugFrom ? { slug: key } : { id: key }) };
    const row = await this.d(cfg.model).findFirst({ where, ...(cfg.include ? { include: cfg.include } : {}) });
    if (!row) throw new NotFoundException('Not found');
    return this.shapePublic(cfg, row, viewer);
  }

  async listAdmin(cfg: EntityConfig, userId: string, q: ListQuery) {
    await this.assertCan(userId, cfg.managePermission);
    const pageSize = Math.min(Math.max(Number(q.pageSize) || 20, 1), 100);
    const page = Math.max(Number(q.page) || 1, 1);
    const where = this.buildWhere(cfg, q, {}, false);
    const delegate = this.d(cfg.model);
    const [items, total] = await Promise.all([
      delegate.findMany({ where, orderBy: cfg.adminOrder, skip: (page - 1) * pageSize, take: pageSize, ...(cfg.include ? { include: cfg.include } : {}) }),
      delegate.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }

  async getAdmin(cfg: EntityConfig, userId: string, id: string) {
    await this.assertCan(userId, cfg.managePermission);
    const row = await this.d(cfg.model).findUnique({ where: { id }, ...(cfg.include ? { include: cfg.include } : {}) });
    if (!row) throw new NotFoundException('Not found');
    return row;
  }

  private buildWhere(cfg: EntityConfig, q: ListQuery, base: Record<string, unknown>, isPublic: boolean) {
    const and: Record<string, unknown>[] = [base];
    for (const f of cfg.filters) {
      const v = q[f];
      if (typeof v === 'string' && v) and.push({ [f]: v });
    }
    if (!isPublic && q.status && cfg.workflow !== 'none') and.push({ status: String(q.status) });
    if (typeof q.q === 'string' && q.q.trim()) {
      and.push({ OR: cfg.searchFields.map((f) => ({ [f]: { contains: q.q!.toString().trim(), mode: 'insensitive' } })) });
    }
    const now = new Date();
    if (cfg.model === 'event' && q.when === 'upcoming') and.push({ startsAt: { gte: now } });
    if (cfg.model === 'event' && q.when === 'past') and.push({ startsAt: { lt: now } });
    if (isPublic && cfg.model === 'announcement') {
      and.push({ OR: [{ startsOn: null }, { startsOn: { lte: now } }] }, { OR: [{ endsOn: null }, { endsOn: { gte: now } }] });
    }
    return { AND: and };
  }

  // --------------------------------------------------------------- writes

  async create(cfg: EntityConfig, actorId: string, input: Record<string, unknown>, ip?: string) {
    await this.assertCan(actorId, cfg.managePermission);
    const data = validateFields(cfg.fields, input, 'create');
    await this.assertRefs(cfg, data);
    this.assertRules(cfg, data);

    if (cfg.slugFrom) {
      const delegate = this.d(cfg.model);
      data.slug = await uniqueSlug(String(data[cfg.slugFrom]), async (s) => Boolean(await delegate.findUnique({ where: { slug: s } })));
    }
    if (cfg.workflow !== 'none') data.status = 'DRAFT';
    if (HAS_CREATED_BY.has(cfg.model)) data.createdById = actorId;

    const created = await this.d(cfg.model).create({ data, ...(cfg.include ? { include: cfg.include } : {}) });
    await this.audit.record({
      actorId, action: `content.${cfg.key}.created`, entityType: cfg.model, entityId: created.id,
      newState: diffFields({}, data), ipAddress: ip,
    });
    return created;
  }

  async update(cfg: EntityConfig, actorId: string, id: string, input: Record<string, unknown>, ip?: string) {
    await this.assertCan(actorId, cfg.managePermission);
    const existing = await this.d(cfg.model).findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Not found');
    const patch = validateFields(cfg.fields, input, 'update');
    await this.assertRefs(cfg, patch);
    const merged = { ...existing, ...patch };
    this.assertRules(cfg, merged);
    if (cfg.consent && existing.status === 'PUBLISHED') {
      assertConsentForPublication(
        { involvesMinors: cfg.consent.minorsField ? Boolean(merged[cfg.consent.minorsField]) : false, consentConfirmed: Boolean(merged.consentConfirmed) },
        'PUBLISHED', cfg.consent.always,
      );
    }
    const updated = await this.d(cfg.model).update({ where: { id }, data: patch, ...(cfg.include ? { include: cfg.include } : {}) });
    await this.audit.record({
      actorId, action: `content.${cfg.key}.updated`, entityType: cfg.model, entityId: id,
      newState: diffFields(existing, patch), ipAddress: ip,
    });
    return updated;
  }

  async transition(cfg: EntityConfig, actorId: string, id: string, to: string, ip?: string) {
    if (cfg.workflow === 'none') throw new BadRequestException('This content type has no workflow');
    await this.assertCan(actorId, cfg.managePermission);
    const existing = await this.d(cfg.model).findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Not found');
    const from = String(existing.status);
    const data: Record<string, unknown> = { status: to };

    if (cfg.workflow === 'content') {
      assertContentTransition(from, to);
      const needsPublishRight = ['APPROVED', 'PUBLISHED'].includes(to) || from === 'PUBLISHED';
      if (needsPublishRight) await this.assertCan(actorId, cfg.publishPermission ?? cfg.managePermission);
      if (cfg.consent) {
        assertConsentForPublication(
          { involvesMinors: cfg.consent.minorsField ? Boolean(existing[cfg.consent.minorsField]) : false, consentConfirmed: Boolean(existing.consentConfirmed) },
          to, cfg.consent.always,
        );
      }
      if (to === 'PUBLISHED' && HAS_PUBLISHED_AT.has(cfg.model) && !existing.publishedAt) data.publishedAt = new Date();
    } else {
      if (!EVENT_TRANSITIONS[from]?.includes(to)) throw new ConflictException(`Cannot change status from ${from} to ${to}`);
      if (to === 'REGISTRATION_OPEN' && !existing.registrationEnabled) {
        throw new BadRequestException('Enable registration on the event before opening it');
      }
    }
    const updated = await this.d(cfg.model).update({ where: { id }, data });
    await this.audit.record({
      actorId, action: `content.${cfg.key}.status_changed`, entityType: cfg.model, entityId: id,
      previousState: { status: from }, newState: { status: to }, ipAddress: ip,
    });
    return updated;
  }

  async remove(cfg: EntityConfig, actorId: string, id: string, ip?: string) {
    await this.assertCan(actorId, cfg.managePermission);
    const existing = await this.d(cfg.model).findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Not found');
    if (cfg.workflow !== 'none' && existing.status !== 'DRAFT') {
      throw new ConflictException('Only drafts can be deleted. Archive published content instead.');
    }
    if (cfg.workflow === 'none' && !HARD_DELETE_ALWAYS.has(cfg.model)) {
      throw new ConflictException('This item cannot be deleted; mark it inactive instead.');
    }
    if (cfg.model === 'event') {
      const regs = await this.prisma.eventRegistration.count({ where: { eventId: id } });
      if (regs > 0) throw new ConflictException('This event has registrations and cannot be deleted. Archive it instead.');
    }
    await this.d(cfg.model).delete({ where: { id } });
    await this.audit.record({
      actorId, action: `content.${cfg.key}.deleted`, entityType: cfg.model, entityId: id,
      previousState: diffFields({}, existing), ipAddress: ip,
    });
    return { ok: true };
  }

  // ---------------------------------------------------------- validation

  private async assertRefs(cfg: EntityConfig, data: Record<string, unknown>) {
    for (const [name, def] of Object.entries(cfg.fields)) {
      if (def.type !== 'ref') continue;
      const id = data[name];
      if (typeof id !== 'string') continue;
      const found = await this.d(def.model).findUnique({ where: { id } });
      if (!found) throw new BadRequestException(`"${name}" refers to something that does not exist`);
      if (def.model === 'mediaAsset') this.assertAssetFit(cfg, name, found, data);
    }
  }

  private assertAssetFit(cfg: EntityConfig, field: string, asset: Row, data: Record<string, unknown>) {
    const visibility = String(asset.visibility);
    if (cfg.model === 'mediaItem' && visibility !== 'PUBLIC') {
      throw new BadRequestException('Public media must use publicly visible files');
    }
    if (cfg.model === 'resource' && field === 'fileAssetId') {
      const access = String(data.access ?? 'PUBLIC');
      if (access !== 'PUBLIC' && visibility !== 'PRIVATE') {
        throw new BadRequestException('Restricted resources must use a private file. Upload it as private.');
      }
    }
  }

  private assertRules(cfg: EntityConfig, d: Record<string, unknown>) {
    const asDate = (v: unknown) => (v instanceof Date ? v : v ? new Date(String(v)) : null);
    if (cfg.model === 'event') {
      const s = asDate(d.startsAt), e = asDate(d.endsAt), dl = asDate(d.registrationDeadline);
      if (s && e && e < s) throw new BadRequestException('Event end cannot be before its start');
      if (s && dl && dl > s) throw new BadRequestException('Registration deadline cannot be after the event starts');
    }
    if (cfg.model === 'campaign') {
      const s = asDate(d.startsOn), e = asDate(d.endsOn);
      if (s && e && e < s) throw new BadRequestException('Campaign end cannot be before its start');
    }
  }
}
