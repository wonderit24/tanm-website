import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { AuthUser } from './types.js';

/** Injects the authenticated user (or null on optional-auth routes). */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser | null => {
    const req = ctx.switchToHttp().getRequest<{ user?: AuthUser | null }>();
    return req.user ?? null;
  },
);
