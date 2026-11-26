import { describe, expect, it } from 'vitest';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { grant, makeWorld, seedUser } from '../../test/support/world.js';
import { UsersService } from './users.service.js';

function setup(actorRole: 'Super Admin' | 'Finance Officer' = 'Super Admin') {
  const w = makeWorld();
  const service = new UsersService(w.db as never, w.audit, w.permissions);
  for (const name of ['Super Admin', 'Finance Officer']) if (!w.db.all('role').some((r) => r.name === name)) w.db.seed('role', { name });
  const actor = seedUser(w.db, 'actor@x.test');
  grant(w.db, actor.id as string, actorRole, []);
  const target = seedUser(w.db, 'target@x.test');
  const finance = w.db.all('role').find((r) => r.name === 'Finance Officer')!;
  w.db.seed('userRole', { userId: target.id, roleId: finance.id });
  return { w, service, actor: actor.id as string, target: target.id as string };
}
const rolesOf = (w: ReturnType<typeof makeWorld>, userId: string) =>
  w.db.all('userRole').filter((ur) => ur.userId === userId).map((ur) => w.db.all('role').find((r) => r.id === ur.roleId)!.name);

describe('UsersService.setRoles', () => {
  it('lets a Super Admin change roles; the change and its audit entry commit together', async () => {
    const { w, service, actor, target } = setup();
    await service.setRoles(actor, target, ['Super Admin']);
    expect(rolesOf(w, target)).toEqual(['Super Admin']);
    expect(w.db.all('auditLog')[0]).toMatchObject({ action: 'user.roles_changed', actorId: actor, previousState: { roles: ['Finance Officer'] }, newState: { roles: ['Super Admin'] } });
  });
  it('rolls the role change back if the audit entry cannot be written', async () => {
    const { w, service, actor, target } = setup();
    w.db.failNext = { model: 'auditLog', error: new Error('audit down') };
    await expect(service.setRoles(actor, target, ['Super Admin'])).rejects.toThrow('audit down');
    expect(rolesOf(w, target)).toEqual(['Finance Officer']);
  });
  it('stops a non-Super-Admin from granting Super Admin', async () => {
    const { w, service, actor, target } = setup('Finance Officer');
    await expect(service.setRoles(actor, target, ['Super Admin'])).rejects.toThrow(ForbiddenException);
    expect(rolesOf(w, target)).toEqual(['Finance Officer']);
  });
  it('stops a Super Admin from removing their own Super Admin role (lock-out)', async () => {
    const { w, service, actor } = setup();
    await expect(service.setRoles(actor, actor, [])).rejects.toThrow(ForbiddenException);
    expect(rolesOf(w, actor)).toEqual(['Super Admin']);
  });
  it('rejects unknown role names', async () => {
    const { service, actor, target } = setup();
    await expect(service.setRoles(actor, target, ['Made Up Role'])).rejects.toThrow(BadRequestException);
  });
});

describe('UsersService.setActive', () => {
  it('prevents deactivating your own account', async () => {
    const { service, actor } = setup();
    await expect(service.setActive(actor, actor, false)).rejects.toThrow(ForbiddenException);
  });
  it('deactivation revokes sessions, and rolls back entirely if the audit entry fails', async () => {
    const { w, service, actor, target } = setup();
    w.db.seed('refreshToken', { userId: target, tokenHash: 'h1', expiresAt: new Date(Date.now() + 1e6) });
    w.db.failNext = { model: 'auditLog', error: new Error('audit down') };
    await expect(service.setActive(actor, target, false)).rejects.toThrow('audit down');
    expect(w.db.all('user').find((u) => u.id === target)!.isActive).toBe(true);
    expect(w.db.all('refreshToken')[0].revokedAt).toBeUndefined();

    await service.setActive(actor, target, false);
    expect(w.db.all('user').find((u) => u.id === target)!.isActive).toBe(false);
    expect(w.db.all('refreshToken')[0].revokedAt).toBeInstanceOf(Date);
  });
});
