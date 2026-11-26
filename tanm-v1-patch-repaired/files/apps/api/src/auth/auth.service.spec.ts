import { describe, expect, it, vi } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import { AuthService, hashToken } from './auth.service.js';

function setup(stored: Record<string, unknown> | null) {
  const prisma = {
    refreshToken: {
      findUnique: vi.fn().mockResolvedValue(stored),
      update: vi.fn().mockResolvedValue({}),
      updateMany: vi.fn().mockResolvedValue({ count: 3 }),
      create: vi.fn().mockResolvedValue({}),
    },
  };
  const jwt = { signAsync: vi.fn().mockResolvedValue('access-token') };
  const config = { get: vi.fn() };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const svc = new AuthService(prisma as never, jwt as never, config as never, {} as never, audit as never, {} as never);
  return { svc, prisma, audit };
}

const user = { id: 'u1', email: 'a@b.co', isActive: true };
const future = new Date(Date.now() + 3_600_000);

describe('refresh token rotation', () => {
  it('rotates a valid token: revokes the old one and issues a new one', async () => {
    const { svc, prisma } = setup({ id: 't1', userId: 'u1', revokedAt: null, expiresAt: future, user });
    const res = await svc.rotateRefreshToken('raw-token');
    expect(res.accessToken).toBe('access-token');
    expect(res.refreshToken).toBeTruthy();
    expect(prisma.refreshToken.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 't1' } }));
    expect(prisma.refreshToken.create).toHaveBeenCalled();
  });
  it('stores only a hash of the token', async () => {
    const { svc, prisma } = setup({ id: 't1', userId: 'u1', revokedAt: null, expiresAt: future, user });
    await svc.rotateRefreshToken('raw-token');
    expect(prisma.refreshToken.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { tokenHash: hashToken('raw-token') } }));
    expect(JSON.stringify(prisma.refreshToken.create.mock.calls)).not.toContain('raw-token');
  });
  it('rejects unknown, expired and inactive-user tokens', async () => {
    await expect(setup(null).svc.rotateRefreshToken('x')).rejects.toThrow(UnauthorizedException);
    await expect(setup({ id: 't', userId: 'u1', revokedAt: null, expiresAt: new Date(0), user }).svc.rotateRefreshToken('x')).rejects.toThrow(UnauthorizedException);
    await expect(setup({ id: 't', userId: 'u1', revokedAt: null, expiresAt: future, user: { ...user, isActive: false } }).svc.rotateRefreshToken('x')).rejects.toThrow(UnauthorizedException);
  });
  it('treats re-use of an old revoked token as theft and revokes every session', async () => {
    const { svc, prisma, audit } = setup({ id: 't1', userId: 'u1', revokedAt: new Date(Date.now() - 600_000), expiresAt: future, user });
    await expect(svc.rotateRefreshToken('old')).rejects.toThrow(UnauthorizedException);
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'u1', revokedAt: null } }));
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'auth.refresh_reuse_detected' }));
  });
  it('tolerates a near-simultaneous refresh from a second tab without revoking everything', async () => {
    const { svc, prisma } = setup({ id: 't1', userId: 'u1', revokedAt: new Date(Date.now() - 2_000), expiresAt: future, user });
    await expect(svc.rotateRefreshToken('just-rotated')).rejects.toThrow(UnauthorizedException);
    expect(prisma.refreshToken.updateMany).not.toHaveBeenCalled();
  });
});
