import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { createFakePrisma } from '../../test/support/fake-prisma.js';
import { AuditService } from '../audit/audit.service.js';
import { AuthService, hashToken } from './auth.service.js';
import { PermissionsService } from './permissions.service.js';

function setup() {
  const db = createFakePrisma();
  const mail = { send: vi.fn(async () => 'SENT') };
  const config = { get: vi.fn((k: string) => (k === 'WEB_APP_URL' ? 'https://tanm.test' : undefined)) };
  const svc = new AuthService(db as never, { signAsync: vi.fn(async () => 't') } as never, config as never, mail as never, new AuditService(db as never), new PermissionsService(db as never));
  const tokenFromMail = () => /token=([\w-]+)/.exec((mail.send.mock.calls.at(-1)?.[0] as { text: string }).text)![1];
  return { db, mail, svc, tokenFromMail };
}

describe('password reset', () => {
  it('does not reveal whether an email exists: identical response, and no email or token for unknown addresses', async () => {
    const { db, mail, svc } = setup();
    await svc.register({ email: 'real@x.test', password: 'old password 1' });
    const known = await svc.requestPasswordReset('real@x.test');
    const unknown = await svc.requestPasswordReset('ghost@x.test');
    expect(known).toEqual(unknown);
    expect(mail.send).toHaveBeenCalledTimes(1);
    expect(db.all('passwordResetToken')).toHaveLength(1);
  });

  it('stores only a hash of the token, and a valid token sets the new password exactly once', async () => {
    const { db, svc, tokenFromMail } = setup();
    await svc.register({ email: 'a@x.test', password: 'old password 1' });
    await svc.requestPasswordReset('a@x.test');
    const token = tokenFromMail();
    expect(JSON.stringify(db.all('passwordResetToken'))).not.toContain(token);
    expect(db.all('passwordResetToken')[0].tokenHash).toBe(hashToken(token));

    await svc.resetPassword(token, 'brand new password');
    await expect(svc.login({ email: 'a@x.test', password: 'brand new password' })).resolves.toMatchObject({ accessToken: 't' });
    await expect(svc.login({ email: 'a@x.test', password: 'old password 1' })).rejects.toThrow(UnauthorizedException);
    await expect(svc.resetPassword(token, 'another one here')).rejects.toThrow(BadRequestException); // single use
  });

  it('rejects expired and unknown tokens', async () => {
    const { db, svc, tokenFromMail } = setup();
    await svc.register({ email: 'a@x.test', password: 'old password 1' });
    await svc.requestPasswordReset('a@x.test');
    const token = tokenFromMail();
    db.all('passwordResetToken')[0].expiresAt = new Date(Date.now() - 1000);
    await expect(svc.resetPassword(token, 'brand new password')).rejects.toThrow(BadRequestException);
    await expect(svc.resetPassword('x'.repeat(40), 'brand new password')).rejects.toThrow(BadRequestException);
  });

  it('a reset or password change signs the user out everywhere (refresh tokens revoked)', async () => {
    const { db, svc, tokenFromMail } = setup();
    const u = await svc.register({ email: 'a@x.test', password: 'old password 1' });
    await svc.createRefreshToken(u.id); await svc.createRefreshToken(u.id);
    await svc.requestPasswordReset('a@x.test');
    await svc.resetPassword(tokenFromMail(), 'brand new password');
    expect(db.all('refreshToken').every((t) => t.revokedAt instanceof Date)).toBe(true);

    await svc.createRefreshToken(u.id);
    await expect(svc.changePassword(u.id, { currentPassword: 'WRONG', newPassword: 'yet another one' })).rejects.toThrow(UnauthorizedException);
    await svc.changePassword(u.id, { currentPassword: 'brand new password', newPassword: 'yet another one' });
    expect(db.all('refreshToken').filter((t) => !t.revokedAt)).toHaveLength(0);
  });

  it('deactivated accounts get no reset token', async () => {
    const { db, mail, svc } = setup();
    const u = await svc.register({ email: 'a@x.test', password: 'old password 1' });
    db.all('user').find((x) => x.id === u.id)!.isActive = false;
    await svc.requestPasswordReset('a@x.test');
    expect(mail.send).not.toHaveBeenCalled();
  });
});
