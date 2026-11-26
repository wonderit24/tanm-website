import { describe, expect, it, vi } from 'vitest';
import { AuditService, sanitizeForAudit, toAuditData } from './audit.service.js';
import { createFakePrisma } from '../../test/support/fake-prisma.js';

describe('sanitizeForAudit', () => {
  it('strips secrets at any depth', () => {
    const out = sanitizeForAudit({ email: 'a@b.co', passwordHash: 'x', nested: { refreshToken: 'y', ok: 1 }, list: [{ tokenHash: 'z', v: 2 }] }) as Record<string, unknown>;
    expect(out).toEqual({ email: 'a@b.co', nested: { ok: 1 }, list: [{ v: 2 }] });
  });
  it('makes dates and decimals JSON-safe', () => {
    class Decimal { toFixed(n: number) { return (12.5).toFixed(n); } }
    const out = sanitizeForAudit({ at: new Date('2026-01-01T00:00:00Z'), amount: new Decimal() }) as Record<string, unknown>;
    expect(out).toEqual({ at: '2026-01-01T00:00:00.000Z', amount: '12.50' });
  });
});

describe('toAuditData: Prisma cannot store a plain null in a JSON column', () => {
  it('omits empty state fields instead of sending null', () => {
    const data = toAuditData({ action: 'x', entityType: 'T' });
    expect(data.previousState).toBeUndefined();
    expect(data.newState).toBeUndefined();
    expect(data.metadata).toBeUndefined();
  });
  it('writes successfully to a database that enforces the rule (regression test for the null-JSON defect)', async () => {
    const db = createFakePrisma();
    const audit = new AuditService(db as never);
    await audit.record({ action: 'no.state', entityType: 'T' }, true); // would throw if null reached the JSON columns
    await audit.recordTx(db as never, { action: 'tx.no.state', entityType: 'T' });
    expect(db.all('auditLog')).toHaveLength(2);
  });
});

describe('AuditService', () => {
  it('record() swallows storage errors by default but rethrows in strict mode', async () => {
    const prisma = { auditLog: { create: vi.fn().mockRejectedValue(new Error('db down')) } };
    const svc = new AuditService(prisma as never);
    await expect(svc.record({ action: 'x', entityType: 'T' })).resolves.toBeUndefined();
    await expect(svc.record({ action: 'x', entityType: 'T' }, true)).rejects.toThrow('db down');
  });
  it('recordTx() NEVER swallows errors, so the caller\'s transaction rolls back', async () => {
    const tx = { auditLog: { create: vi.fn().mockRejectedValue(new Error('db down')) } };
    await expect(new AuditService({} as never).recordTx(tx as never, { action: 'x', entityType: 'T' })).rejects.toThrow('db down');
  });
});
