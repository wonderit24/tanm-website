import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import { PermissionsService } from '../auth/permissions.service.js';
import { PrismaService } from '../prisma.service.js';

export const SUPER_ADMIN = 'Super Admin';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly permissions: PermissionsService,
  ) {}

  updateProfile(userId: string, data: { firstName?: string; lastName?: string; phone?: string }) {
    return this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(data.firstName !== undefined ? { firstName: data.firstName.trim() || null } : {}),
        ...(data.lastName !== undefined ? { lastName: data.lastName.trim() || null } : {}),
        ...(data.phone !== undefined ? { phone: data.phone.trim() || null } : {}),
      },
      select: { id: true, email: true, firstName: true, lastName: true, phone: true },
    });
  }

  async list(search: string | undefined, skip: number, take: number) {
    const where = search
      ? { OR: [
          { email: { contains: search, mode: 'insensitive' as const } },
          { firstName: { contains: search, mode: 'insensitive' as const } },
          { lastName: { contains: search, mode: 'insensitive' as const } },
        ] }
      : {};
    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where, skip, take, orderBy: { createdAt: 'desc' },
        select: {
          id: true, email: true, firstName: true, lastName: true, isActive: true, createdAt: true, lastLoginAt: true,
          userRoles: { select: { role: { select: { name: true } } } },
          partner: { select: { id: true, status: true } },
        },
      }),
      this.prisma.user.count({ where }),
    ]);
    return {
      items: items.map(({ userRoles, ...u }) => ({ ...u, roles: userRoles.map((r) => r.role.name) })),
      total,
    };
  }

  listRoles() {
    return this.prisma.role.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true, description: true, permissions: { select: { permission: { select: { key: true } } } } },
    });
  }

  /**
   * Replaces a user's roles. Guard rails: only a Super Admin may grant or revoke Super Admin,
   * and nobody may remove their own Super Admin role (prevents accidental lock-out).
   */
  async setRoles(actorId: string, targetId: string, roleNames: string[]) {
    const target = await this.prisma.user.findUnique({
      where: { id: targetId }, select: { id: true, userRoles: { select: { role: { select: { id: true, name: true } } } } },
    });
    if (!target) throw new NotFoundException('User not found');

    const unique = [...new Set(roleNames)];
    const roles = await this.prisma.role.findMany({ where: { name: { in: unique } }, select: { id: true, name: true } });
    if (roles.length !== unique.length) throw new BadRequestException('One or more roles do not exist');

    const before = target.userRoles.map((r) => r.role.name);
    const touchesSuperAdmin = before.includes(SUPER_ADMIN) !== unique.includes(SUPER_ADMIN);
    if (touchesSuperAdmin) {
      const actor = await this.permissions.getAccess(actorId);
      if (!actor.roles.includes(SUPER_ADMIN)) throw new ForbiddenException('Only a Super Admin can change Super Admin access');
      if (actorId === targetId && before.includes(SUPER_ADMIN)) {
        throw new ForbiddenException('You cannot remove your own Super Admin role');
      }
    }

    // Role change and its mandatory audit entry are one transaction: no audit entry, no change.
    await this.prisma.$transaction(async (db) => {
      await db.userRole.deleteMany({ where: { userId: targetId } });
      if (roles.length) await db.userRole.createMany({ data: roles.map((r) => ({ userId: targetId, roleId: r.id })) });
      await this.audit.recordTx(db, {
        actorId, action: 'user.roles_changed', entityType: 'User', entityId: targetId,
        previousState: { roles: before }, newState: { roles: unique },
      });
    });
    return { id: targetId, roles: unique };
  }

  async setActive(actorId: string, targetId: string, isActive: boolean) {
    if (actorId === targetId && !isActive) throw new ForbiddenException('You cannot deactivate your own account');
    const target = await this.prisma.user.findUnique({ where: { id: targetId }, select: { id: true, isActive: true } });
    if (!target) throw new NotFoundException('User not found');
    await this.prisma.$transaction(async (db) => {
      await db.user.update({ where: { id: targetId }, data: { isActive } });
      if (!isActive) {
        await db.refreshToken.updateMany({ where: { userId: targetId, revokedAt: null }, data: { revokedAt: new Date() } });
      }
      await this.audit.recordTx(db, {
        actorId, action: isActive ? 'user.reactivated' : 'user.deactivated', entityType: 'User', entityId: targetId,
        previousState: { isActive: target.isActive }, newState: { isActive },
      });
    });
    return { id: targetId, isActive };
  }
}
