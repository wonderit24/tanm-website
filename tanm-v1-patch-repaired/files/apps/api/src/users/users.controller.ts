import { Body, Controller, Get, Param, Patch, Put, Query, UseGuards } from '@nestjs/common';
import { ArrayMaxSize, IsArray, IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { PermissionsGuard } from '../auth/permissions.guard.js';
import { RequirePermissions } from '../auth/permissions.decorator.js';
import { PERMISSIONS } from '../common/constants.js';
import { CurrentUser } from '../common/current-user.decorator.js';
import { PaginationQuery, pageArgs } from '../common/pagination.js';
import type { AuthUser } from '../common/types.js';
import { UsersService } from './users.service.js';

class UpdateProfileDto {
  @IsOptional() @IsString() @MaxLength(100) firstName?: string;
  @IsOptional() @IsString() @MaxLength(100) lastName?: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
}
class UsersQuery extends PaginationQuery {
  @IsOptional() @IsString() @MaxLength(100) search?: string;
}
class SetRolesDto {
  @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) roles!: string[];
}
class SetActiveDto {
  @IsBoolean() isActive!: boolean;
}

@Controller()
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Patch('users/me')
  updateMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto) {
    return this.users.updateProfile(user.userId, dto);
  }

  @Get('admin/users')
  @UseGuards(PermissionsGuard)
  @RequirePermissions(PERMISSIONS.USERS_VIEW)
  async list(@Query() q: UsersQuery) {
    const { skip, take, page, pageSize } = pageArgs(q);
    const r = await this.users.list(q.search, skip, take);
    return { ...r, page, pageSize };
  }

  @Get('admin/roles')
  @UseGuards(PermissionsGuard)
  @RequirePermissions(PERMISSIONS.USERS_VIEW)
  roles() {
    return this.users.listRoles();
  }

  @Put('admin/users/:id/roles')
  @UseGuards(PermissionsGuard)
  @RequirePermissions(PERMISSIONS.USERS_MANAGE)
  setRoles(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: SetRolesDto) {
    return this.users.setRoles(user.userId, id, dto.roles);
  }

  @Patch('admin/users/:id/active')
  @UseGuards(PermissionsGuard)
  @RequirePermissions(PERMISSIONS.USERS_MANAGE)
  setActive(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: SetActiveDto) {
    return this.users.setActive(user.userId, id, dto.isActive);
  }
}
