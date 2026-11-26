import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service.js';

export interface UserAccess {
  roles: string[];
  permissions: string[];
}

@Injectable()
export class PermissionsService {
  constructor(private readonly prisma: PrismaService) {}

  async getAccess(userId: string): Promise<UserAccess> {
    const userRoles = await this.prisma.userRole.findMany({
      where: { userId },
      select: {
        role: { select: { name: true, permissions: { select: { permission: { select: { key: true } } } } } },
      },
    });
    const roles = userRoles.map((ur) => ur.role.name);
    const permissions = [...new Set<string>(userRoles.flatMap((ur) => ur.role.permissions.map((rp) => rp.permission.key as string)))];
    return { roles, permissions };
  }

  async hasPermission(userId: string, permission: string): Promise<boolean> {
    const { permissions } = await this.getAccess(userId);
    return permissions.includes(permission);
  }
}
