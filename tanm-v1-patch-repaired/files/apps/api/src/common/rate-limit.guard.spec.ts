import { afterEach, describe, expect, it } from 'vitest';
import { HttpException } from '@nestjs/common';
import { RateLimitGuard } from './rate-limit.guard.js';

const ctx = (ip: string) =>
  ({
    getHandler: () => () => undefined,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => ({ ip, method: 'POST', path: '/auth/login' }) }),
  }) as never;

const guard = () => new RateLimitGuard({ getAllAndOverride: () => ({ limit: 2, windowSeconds: 60 }) } as never);

afterEach(() => {
  delete process.env.RATE_LIMIT_DISABLED;
});

describe('RateLimitGuard', () => {
  it('allows requests up to the limit then answers 429', () => {
    const g = guard();
    expect(g.canActivate(ctx('1.1.1.1'))).toBe(true);
    expect(g.canActivate(ctx('1.1.1.1'))).toBe(true);
    expect(() => g.canActivate(ctx('1.1.1.1'))).toThrow(HttpException);
  });
  it('counts each client separately', () => {
    const g = guard();
    g.canActivate(ctx('1.1.1.1')); g.canActivate(ctx('1.1.1.1'));
    expect(g.canActivate(ctx('2.2.2.2'))).toBe(true);
  });
  it('can be disabled for local load tests', () => {
    process.env.RATE_LIMIT_DISABLED = 'true';
    const g = guard();
    for (let i = 0; i < 10; i++) expect(g.canActivate(ctx('1.1.1.1'))).toBe(true);
  });
});
