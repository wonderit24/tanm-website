import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';

export const RATE_LIMIT_KEY = 'rateLimit';
export interface RateLimitOptions { limit: number; windowSeconds: number }

/** Per-route override: @RateLimit(5, 60) = 5 requests per 60 seconds per client IP. */
export const RateLimit = (limit: number, windowSeconds: number) =>
  SetMetadata(RATE_LIMIT_KEY, { limit, windowSeconds } satisfies RateLimitOptions);

const DEFAULT_LIMIT: RateLimitOptions = { limit: 300, windowSeconds: 60 };

/**
 * Simple in-memory fixed-window limiter. Adequate for a single API instance.
 * For multiple instances, replace the store with Redis (documented in docs/SECURITY.md).
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();

  constructor(private readonly reflector: Reflector) {
    const timer = setInterval(() => this.sweep(), 60_000);
    (timer as unknown as { unref?: () => void }).unref?.(); // do not keep the process alive just for housekeeping
  }

  canActivate(context: ExecutionContext): boolean {
    if (process.env.RATE_LIMIT_DISABLED === 'true') return true;
    const opts =
      this.reflector.getAllAndOverride<RateLimitOptions>(RATE_LIMIT_KEY, [context.getHandler(), context.getClass()]) ??
      DEFAULT_LIMIT;
    const req = context.switchToHttp().getRequest<Request>();
    const key = `${req.ip ?? 'unknown'}|${req.method}|${req.route?.path ?? req.path}`;
    const now = Date.now();
    const entry = this.hits.get(key);
    if (!entry || entry.resetAt <= now) {
      this.hits.set(key, { count: 1, resetAt: now + opts.windowSeconds * 1000 });
      return true;
    }
    entry.count += 1;
    if (entry.count > opts.limit) {
      throw new HttpException('Too many requests. Please try again shortly.', HttpStatus.TOO_MANY_REQUESTS);
    }
    return true;
  }

  private sweep() {
    const now = Date.now();
    for (const [k, v] of this.hits) if (v.resetAt <= now) this.hits.delete(k);
  }
}
