import type { Request } from 'express';

export interface AuthUser {
  userId: string;
  email: string;
}

export interface AuthenticatedRequest extends Request {
  user: AuthUser;
}

export interface MaybeAuthenticatedRequest extends Request {
  user?: AuthUser | null;
}

export interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}
