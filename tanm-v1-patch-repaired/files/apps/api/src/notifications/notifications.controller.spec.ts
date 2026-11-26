import { describe, expect, it, vi } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { NotificationsController } from './notifications.controller.js';

function setup(permissions: string[]) {
  const notifications = { broadcast: vi.fn().mockResolvedValue({ recipients: 3 }) };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const access = { getAccess: vi.fn().mockResolvedValue({ roles: [], permissions }) };
  return { ctrl: new NotificationsController(notifications as never, audit as never, access as never), notifications, audit };
}
const user = { userId: 'u1', email: 'u@x.co' };
const dto = (audience: 'ALL' | 'PARTNERS') => ({ audience, title: 'Hello', body: 'World' });

describe('broadcast permissions', () => {
  it('lets a Communications Manager message everyone and audits it', async () => {
    const { ctrl, notifications, audit } = setup(['communications.manage']);
    await ctrl.broadcast(user, dto('ALL'));
    expect(notifications.broadcast).toHaveBeenCalled();
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'notification.broadcast' }));
  });
  it('lets a Partnership Officer message partners only', async () => {
    const { ctrl } = setup(['partnership.manage_partners']);
    await expect(ctrl.broadcast(user, dto('PARTNERS'))).resolves.toEqual({ recipients: 3 });
    await expect(ctrl.broadcast(user, dto('ALL'))).rejects.toThrow(ForbiddenException);
  });
  it('blocks everyone else', async () => {
    const { ctrl, notifications } = setup(['events.manage']);
    await expect(ctrl.broadcast(user, dto('PARTNERS'))).rejects.toThrow(ForbiddenException);
    expect(notifications.broadcast).not.toHaveBeenCalled();
  });
});
