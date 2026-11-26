import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma.service.js';

export interface AuditEntry {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  previousState?: unknown;
  newState?: unknown;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

const SENSITIVE = /password|hash|token|secret/i;

/** Recursively strips secrets and converts Decimal/Date values to JSON-safe forms. */
export function sanitizeForAudit(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(sanitizeForAudit);
  if (typeof value === 'object') {
    const maybeDecimal = value as { toFixed?: (n: number) => string; constructor?: { name?: string } };
    if (maybeDecimal.constructor?.name === 'Decimal' && maybeDecimal.toFixed) return maybeDecimal.toFixed(2);
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([k]) => !SENSITIVE.test(k))
        .map(([k, v]) => [k, sanitizeForAudit(v)]),
    );
  }
  return value;
}

/** Prisma rejects a plain null for JSON columns; an absent value must be omitted (undefined). */
const json = (v: unknown): never | undefined => (v === undefined || v === null ? undefined : (sanitizeForAudit(v) as never));

export function toAuditData(entry: AuditEntry) {
  return {
    actorId: entry.actorId ?? null,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId ?? null,
    previousState: json(entry.previousState),
    newState: json(entry.newState),
    metadata: json(entry.metadata),
    ipAddress: entry.ipAddress ?? null,
  };
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);
  constructor(private readonly prisma: PrismaService) {}

  /**
   * MANDATORY audit entry written with the caller's own transaction client. If this throws, the caller's
   * transaction (the financial/partnership change it describes) rolls back with it: they succeed or fail together.
   */
  async recordTx(db: Prisma.TransactionClient, entry: AuditEntry): Promise<void> {
    await db.auditLog.create({ data: toAuditData(entry) });
  }

  /**
   * Best-effort audit entry for NON-financial events (content edits, logins, etc.). Failures are logged, never thrown.
   * Never use this for money, roles, or partnership decisions: use recordTx inside the operation's transaction.
   */
  async record(entry: AuditEntry, strict = false): Promise<void> {
    try {
      await this.prisma.auditLog.create({ data: toAuditData(entry) });
    } catch (error) {
      this.logger.error(`Failed to write audit log for ${entry.action}`, error as Error);
      if (strict) throw error;
    }
  }
}
