import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { PartnersService } from './partners.service.js';

function setup(partner: { id: string; userId: string; status: string } | null) {
  const prisma = {
    partner: { findUnique: vi.fn().mockResolvedValue(partner) },
    partnershipCommitment: { create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: 'c1', ...data })) },
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const notifications = { notify: vi.fn() };
  return { service: new PartnersService(prisma as never, audit as never, notifications as never), prisma, audit };
}

describe('partner portal access', () => {
  it('denies users who are not partners (an account or a gift does not make you a partner)', async () => {
    const { service } = setup(null);
    await expect(service.requireActivePartner('u1')).rejects.toThrow(ForbiddenException);
  });
  it('denies suspended partners', async () => {
    const { service } = setup({ id: 'p1', userId: 'u1', status: 'SUSPENDED' });
    await expect(service.requireActivePartner('u1')).rejects.toThrow(ForbiddenException);
  });
  it('allows active partners', async () => {
    const { service } = setup({ id: 'p1', userId: 'u1', status: 'ACTIVE' });
    await expect(service.requireActivePartner('u1')).resolves.toMatchObject({ id: 'p1' });
  });
});

describe('partnership commitments are informational', () => {
  it('creates a commitment without any obligation fields and audits it', async () => {
    const { service, prisma, audit } = setup({ id: 'p1', userId: 'u1', status: 'ACTIVE' });
    const created = await service.createCommitment('u1', { frequency: 'MONTHLY', amount: 5000 });
    const data = prisma.partnershipCommitment.create.mock.calls[0][0].data;
    expect(Object.keys(data).sort()).toEqual(['amount', 'frequency', 'notes', 'partnerId']);
    expect(created.id).toBe('c1');
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'partner.commitment_created' }));
  });
  it('rejects non-positive amounts', async () => {
    const { service } = setup({ id: 'p1', userId: 'u1', status: 'ACTIVE' });
    await expect(service.createCommitment('u1', { frequency: 'MONTHLY', amount: 0 })).rejects.toThrow(BadRequestException);
  });
  it('refuses commitments from non-partners', async () => {
    const { service } = setup(null);
    await expect(service.createCommitment('u1', { frequency: 'MONTHLY', amount: 100 })).rejects.toThrow(ForbiddenException);
  });
});
