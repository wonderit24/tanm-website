/* eslint-disable @typescript-eslint/no-explicit-any */
import { vi } from 'vitest';
import { AuditService } from '../../src/audit/audit.service.js';
import { PermissionsService } from '../../src/auth/permissions.service.js';
import { GivingService } from '../../src/giving/giving.service.js';
import { NotificationsService } from '../../src/notifications/notifications.service.js';
import { PartnershipService } from '../../src/partnership/partnership.service.js';
import { createFakePrisma, type FakePrisma } from './fake-prisma.js';
import { createHmac } from 'node:crypto';

/** Provider test double. `verify` is what stands in for Paystack's authoritative verification endpoint. */
export function makeProvider(overrides: Partial<Record<string, any>> = {}) {
  const provider: any = {
    name: 'paystack',
    isConfigured: true,
    initialize: vi.fn(async (i: any) => ({ authorizationUrl: `https://checkout.test/${i.reference}` })),
    verify: vi.fn(),
    verifyWebhookSignature: vi.fn(() => true),
    ...overrides,
  };
  return provider;
}

export interface World {
  db: FakePrisma;
  audit: AuditService;
  notifications: NotificationsService;
  permissions: PermissionsService;
  mail: { send: ReturnType<typeof vi.fn> };
  provider: any;
  giving: GivingService;
  partnership: PartnershipService;
}

export function makeWorld(): World {
  const db = createFakePrisma();
  const mail = { send: vi.fn(async () => 'SENT') };
  const audit = new AuditService(db as never);
  const notifications = new NotificationsService(db as never, mail as never);
  const permissions = new PermissionsService(db as never);
  const provider = makeProvider();
  const config = { get: vi.fn((k: string) => (k === 'WEB_APP_URL' ? 'https://tanm.test' : undefined)) };
  const giving = new GivingService(db as never, audit, notifications, config as never, provider);
  const partnership = new PartnershipService(db as never, audit, notifications);
  return { db, audit, notifications, permissions, mail, provider, giving, partnership };
}

export const seedUser = (db: FakePrisma, email: string, extra: Record<string, unknown> = {}) =>
  db.seed('user', { email, passwordHash: 'x', firstName: email.split('@')[0], lastName: 'Test', ...extra });

/** Creates a role with permissions and assigns it. Returns nothing; use PermissionsService to read it back. */
export function grant(db: FakePrisma, userId: string, roleName: string, permissionKeys: string[]) {
  let role = db.all('role').find((r) => r.name === roleName);
  if (!role) role = db.seed('role', { name: roleName });
  for (const key of permissionKeys) {
    let perm = db.all('permission').find((p) => p.key === key);
    if (!perm) perm = db.seed('permission', { key });
    if (!db.all('rolePermission').some((rp) => rp.roleId === role!.id && rp.permissionId === perm!.id)) db.seed('rolePermission', { roleId: role.id, permissionId: perm.id });
  }
  db.seed('userRole', { userId, roleId: role.id });
}

export function makePartner(db: FakePrisma, userId: string) {
  const app = db.seed('partnershipApplication', { applicantId: userId, status: 'APPROVED' });
  return db.seed('partner', { userId, applicationId: app.id });
}

/** A PENDING electronic payment waiting for confirmation, as it exists after /giving/intents. */
export function seedPendingPayment(db: FakePrisma, opts: { userId?: string | null; amount?: number; reference?: string } = {}) {
  const amount = opts.amount ?? 5000;
  const reference = opts.reference ?? `TANM-ref-${db.all('paymentTransaction').length + 1}`;
  const intent = db.seed('givingIntent', { userId: opts.userId ?? null, donorEmail: 'donor@x.test', amount, purpose: 'GENERAL', reference, status: 'PAYMENT_STARTED' });
  const tx = db.seed('paymentTransaction', { intentId: intent.id, provider: 'paystack', providerReference: reference, amount });
  return { intent, tx, reference, amount };
}

export const charge = (reference: string, amountNaira: number, extra: Record<string, unknown> = {}) => ({
  status: 'success', amount: Math.round(amountNaira * 100), currency: 'NGN', reference, channel: 'card', paidAt: '2026-10-01T10:00:00Z', ...extra,
});

export const webhookBody = (reference: string, id: number, event = 'charge.success') =>
  Buffer.from(JSON.stringify({ event, data: { id, reference, status: 'success', amount: 1, currency: 'NGN' } }));

export const sign = (secret: string, body: Buffer) => createHmac('sha512', secret).update(body).digest('hex');

export const records = (w: World) => w.db.all('givingRecord');
export const receipts = (w: World) => w.db.all('receipt');
export const auditActions = (w: World) => w.db.all('auditLog').map((a) => a.action);
