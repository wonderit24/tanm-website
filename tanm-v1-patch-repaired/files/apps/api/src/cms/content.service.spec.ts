import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { ENTITIES } from './content.config.js';
import { ContentService } from './content.service.js';

function setup(granted: string[], row: Record<string, unknown> = { id: 'm1', status: 'APPROVED', involvesMinors: false, consentConfirmed: false }, opts: { partner?: { status: string } } = {}) {
  const prisma = {
    mediaItem: { findUnique: vi.fn().mockResolvedValue(row), update: vi.fn(async ({ data }: { data: object }) => ({ ...row, ...data })) },
    event: { findUnique: vi.fn().mockResolvedValue({ id: 'e1', status: 'DRAFT', registrationEnabled: false }), update: vi.fn() },
    resource: { findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn().mockResolvedValue(1) },
    partner: { findUnique: vi.fn().mockResolvedValue(opts.partner ?? null) },
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const permissions = {
    hasPermission: vi.fn(async (_u: string, p: string) => granted.includes(p)),
    getAccess: vi.fn(async () => ({ roles: [], permissions: granted })),
  };
  return { service: new ContentService(prisma as never, audit as never, permissions as never), prisma, audit };
}

describe('ContentService permissions and workflow', () => {
  it('refuses writes without the manage permission', async () => {
    const { service } = setup([]);
    await expect(service.create(ENTITIES.media, 'u1', { type: 'MESSAGE', title: 'x' })).rejects.toThrow(ForbiddenException);
  });
  it('lets a manager submit for review but not publish without publish rights', async () => {
    const { service, prisma } = setup(['content.manage'], { id: 'm1', status: 'DRAFT' });
    await expect(service.transition(ENTITIES.media, 'u1', 'm1', 'IN_REVIEW')).resolves.toBeDefined();
    prisma.mediaItem.findUnique.mockResolvedValue({ id: 'm1', status: 'APPROVED' });
    await expect(service.transition(ENTITIES.media, 'u1', 'm1', 'PUBLISHED')).rejects.toThrow(ForbiddenException);
  });
  it('publishes with publish rights and stamps publishedAt', async () => {
    const { service, prisma, audit } = setup(['content.manage', 'content.publish']);
    await service.transition(ENTITIES.media, 'u1', 'm1', 'PUBLISHED');
    expect(prisma.mediaItem.update.mock.calls[0][0].data).toMatchObject({ status: 'PUBLISHED', publishedAt: expect.any(Date) });
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'content.media.status_changed' }));
  });
  it('blocks publishing minors-related media without consent', async () => {
    const { service } = setup(['content.manage', 'content.publish'], { id: 'm1', status: 'APPROVED', involvesMinors: true, consentConfirmed: false });
    await expect(service.transition(ENTITIES.media, 'u1', 'm1', 'PUBLISHED')).rejects.toThrow(BadRequestException);
  });
  it('rejects invalid event lifecycle jumps and opening without registration enabled', async () => {
    const { service, prisma } = setup(['events.manage']);
    await expect(service.transition(ENTITIES.events, 'u1', 'e1', 'REGISTRATION_OPEN')).rejects.toThrow(ConflictException);
    prisma.event.findUnique.mockResolvedValue({ id: 'e1', status: 'PUBLISHED', registrationEnabled: false });
    await expect(service.transition(ENTITIES.events, 'u1', 'e1', 'REGISTRATION_OPEN')).rejects.toThrow(BadRequestException);
  });
  it('refuses to delete published content', async () => {
    const { service } = setup(['content.manage'], { id: 'm1', status: 'PUBLISHED' });
    await expect(service.remove(ENTITIES.media, 'u1', 'm1')).rejects.toThrow(ConflictException);
  });
});

describe('ContentService restricted resources', () => {
  const accessFilter = (prisma: { resource: { findMany: { mock: { calls: unknown[][] } } } }) =>
    JSON.stringify((prisma.resource.findMany.mock.calls[0][0] as { where: unknown }).where);

  it('lists only PUBLIC resources for anonymous visitors (private items never appear in lists or search)', async () => {
    const { service, prisma } = setup([]);
    prisma.resource.findMany.mockResolvedValue([]);
    await service.listPublic(ENTITIES.resources, {}, {});
    expect(accessFilter(prisma)).toContain('"access":{"in":["PUBLIC"]}');
  });
  it('adds REGISTERED for signed-in users but not PARTNERS or STAFF', async () => {
    const { service, prisma } = setup([]);
    prisma.resource.findMany.mockResolvedValue([]);
    await service.listPublic(ENTITIES.resources, {}, { userId: 'u1' });
    expect(accessFilter(prisma)).toContain('"access":{"in":["PUBLIC","REGISTERED"]}');
  });
  it('adds PARTNERS for active partners', async () => {
    const { service, prisma } = setup([], undefined, { partner: { status: 'ACTIVE' } });
    prisma.resource.findMany.mockResolvedValue([]);
    await service.listPublic(ENTITIES.resources, {}, { userId: 'u1' });
    expect(accessFilter(prisma)).toContain('"PARTNERS"');
    expect(accessFilter(prisma)).not.toContain('"STAFF"');
  });
  it('adds STAFF only for people holding an admin permission', async () => {
    const { service, prisma } = setup(['events.manage']);
    prisma.resource.findMany.mockResolvedValue([]);
    await service.listPublic(ENTITIES.resources, {}, { userId: 'u1' });
    expect(accessFilter(prisma)).toContain('"STAFF"');
  });
  it('a direct link to a locked resource reveals only its title (no summary, body or file)', async () => {
    const { service, prisma } = setup([]);
    prisma.resource.findFirst.mockResolvedValue({ id: 'r1', title: 'Leaders guide', access: 'PARTNERS', summary: 'secret', body: 'members only', fileAssetId: 'a1', fileAsset: { id: 'a1' } });
    const res = await service.getPublic(ENTITIES.resources, 'leaders-guide', {});
    expect(res).toMatchObject({ title: 'Leaders guide', locked: true, summary: null, body: null, fileAsset: null, fileAssetId: null });
  });
  it('unlocks a members-only resource for a signed-in user', async () => {
    const { service, prisma } = setup([]);
    prisma.resource.findFirst.mockResolvedValue({ id: 'r1', access: 'REGISTERED', body: 'content' });
    const res = await service.getPublic(ENTITIES.resources, 'x', { userId: 'u1' });
    expect(res).toMatchObject({ body: 'content' });
    expect(res).not.toHaveProperty('locked');
  });
});
