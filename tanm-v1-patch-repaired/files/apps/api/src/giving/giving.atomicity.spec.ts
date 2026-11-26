import { describe, expect, it } from 'vitest';
import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { auditActions, grant, makePartner, makeWorld, receipts, records, seedUser, type World } from '../../test/support/world.js';

const auditDown = () => ({ model: 'auditLog', error: new Error('audit store unavailable') });

/** A partner with a pending manual gift, plus a finance reviewer. */
async function manualGiftSetup() {
  const w = makeWorld();
  const donor = seedUser(w.db, 'donor@x.test');
  makePartner(w.db, donor.id as string);
  const finance = seedUser(w.db, 'finance@x.test');
  grant(w.db, finance.id as string, 'Finance Officer', ['finance.verify_giving', 'finance.correct_giving']);
  const record = await w.giving.submitManual(
    { userId: donor.id as string, email: 'donor@x.test' },
    { amount: 2500, givenOn: new Date().toISOString(), purpose: 'GENERAL', method: 'BANK_TRANSFER', reference: 'TELLER-1' },
  );
  w.db.all('auditLog').length = 0; w.db.all('notification').length = 0; w.mail.send.mockClear();
  return { w, donor, finance, record: record as { id: string } };
}
const stored = (w: World, id: string) => w.db.all('givingRecord').find((r) => r.id === id)!;

describe('manual giving: review is atomic with its mandatory audit entry', () => {
  it('verify: status, receipt, audit entry and notification all commit together; email goes out only after commit', async () => {
    const { w, finance, record, donor } = await manualGiftSetup();
    const res = await w.giving.review(finance.id as string, record.id, 'VERIFY');
    expect(res).toMatchObject({ status: 'VERIFIED', receiptNumber: expect.stringMatching(/^TANM-\d{4}-000001$/) });
    expect(stored(w, record.id)).toMatchObject({ status: 'VERIFIED', verifiedById: finance.id });
    expect(receipts(w)).toHaveLength(1);
    expect(auditActions(w)).toEqual(['giving.manual_verify']);
    const audit = w.db.all('auditLog')[0];
    expect(audit).toMatchObject({ actorId: finance.id, entityType: 'GivingRecord', entityId: record.id, previousState: { status: 'PENDING_VERIFICATION' } });
    expect(audit.newState).toMatchObject({ status: 'VERIFIED' });
    expect(w.db.all('notification')).toHaveLength(1);
    expect(w.db.all('notification')[0]).toMatchObject({ userId: donor.id, emailStatus: 'SENT' });
    expect(w.mail.send).toHaveBeenCalledTimes(1);
  });

  it('if the audit entry cannot be written, the verification is rolled back completely', async () => {
    const { w, finance, record } = await manualGiftSetup();
    w.db.failNext = auditDown();
    await expect(w.giving.review(finance.id as string, record.id, 'VERIFY')).rejects.toThrow('audit store unavailable');

    expect(stored(w, record.id).status).toBe('PENDING_VERIFICATION');
    expect(stored(w, record.id).verifiedById).toBeUndefined();
    expect(receipts(w)).toHaveLength(0);
    expect(w.db.all('counter')).toHaveLength(0); // the receipt sequence number was not burned
    expect(w.db.all('notification')).toHaveLength(0); // no notification for a change that never happened
    expect(w.mail.send).not.toHaveBeenCalled();
    expect(w.db.stats.rolledBack).toBeGreaterThan(0);

    const retry = await w.giving.review(finance.id as string, record.id, 'VERIFY'); // after the outage the retry works
    expect(retry.receiptNumber).toMatch(/000001$/);
  });

  it('reject and request-correction are equally atomic, and notes are mandatory', async () => {
    const { w, finance, record } = await manualGiftSetup();
    await expect(w.giving.review(finance.id as string, record.id, 'REJECT')).rejects.toThrow(BadRequestException);
    w.db.failNext = auditDown();
    await expect(w.giving.review(finance.id as string, record.id, 'REJECT', 'Reference not found')).rejects.toThrow('audit store unavailable');
    expect(stored(w, record.id).status).toBe('PENDING_VERIFICATION');
    w.db.failNext = auditDown();
    await expect(w.giving.review(finance.id as string, record.id, 'REQUEST_CORRECTION', 'Wrong date')).rejects.toThrow('audit store unavailable');
    expect(stored(w, record.id).status).toBe('PENDING_VERIFICATION');
    await w.giving.review(finance.id as string, record.id, 'REQUEST_CORRECTION', 'Wrong date');
    expect(stored(w, record.id).status).toBe('CORRECTION_REQUESTED');
  });

  it('a person can never verify their own gift, and the record is left untouched', async () => {
    const { w, donor, record } = await manualGiftSetup();
    grant(w.db, donor.id as string, 'Finance Officer', ['finance.verify_giving']);
    await expect(w.giving.review(donor.id as string, record.id, 'VERIFY')).rejects.toThrow(ForbiddenException);
    expect(stored(w, record.id).status).toBe('PENDING_VERIFICATION');
    expect(receipts(w)).toHaveLength(0);
  });

  it('double verification (two reviewers at once) issues exactly one receipt', async () => {
    const { w, finance, record } = await manualGiftSetup();
    const other = seedUser(w.db, 'finance2@x.test');
    const results = await Promise.allSettled([w.giving.review(finance.id as string, record.id, 'VERIFY'), w.giving.review(other.id as string, record.id, 'VERIFY')]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(receipts(w)).toHaveLength(1);
  });

  it('concurrent verifications of different gifts get distinct, gap-free receipt numbers', async () => {
    const { w, finance, record, donor } = await manualGiftSetup();
    const second = await w.giving.submitManual({ userId: donor.id as string, email: 'd' }, { amount: 900, givenOn: new Date().toISOString(), purpose: 'GENERAL', method: 'CASH' });
    await Promise.all([w.giving.review(finance.id as string, record.id, 'VERIFY'), w.giving.review(finance.id as string, (second as { id: string }).id, 'VERIFY')]);
    expect(receipts(w).map((r) => r.number).sort()).toEqual([`TANM-${new Date().getUTCFullYear()}-000001`, `TANM-${new Date().getUTCFullYear()}-000002`]);
  });

  it('manual gifts stay unverified, outside totals and statements, until verified', async () => {
    const { w, finance, record, donor } = await manualGiftSetup();
    const year = new Date().getUTCFullYear();
    expect((await w.giving.statement(donor.id as string, year)).total).toBe('0.00');
    expect((await w.giving.myRecords(donor.id as string))[0]).toMatchObject({ status: 'PENDING_VERIFICATION', receipt: null });
    await expect(w.giving.receiptForUser(donor.id as string, record.id)).rejects.toThrow();
    await w.giving.review(finance.id as string, record.id, 'VERIFY');
    expect((await w.giving.statement(donor.id as string, year)).total).toBe('2500.00');
    await expect(w.giving.receiptForUser(donor.id as string, record.id)).resolves.toMatchObject({ amount: '2500.00' });
  });
});

describe('manual giving: submission, resubmission and eligibility', () => {
  it('submission and its audit entry are atomic', async () => {
    const w = makeWorld();
    const donor = seedUser(w.db, 'd@x.test');
    makePartner(w.db, donor.id as string);
    w.db.failNext = auditDown();
    await expect(w.giving.submitManual({ userId: donor.id as string, email: 'd' }, { amount: 1000, givenOn: new Date().toISOString(), purpose: 'GENERAL', method: 'CASH' })).rejects.toThrow('audit store unavailable');
    expect(records(w)).toHaveLength(0);
  });

  it('only ACTIVE partners can record offline gifts', async () => {
    const w = makeWorld();
    const plain = seedUser(w.db, 'plain@x.test');
    const suspended = seedUser(w.db, 'susp@x.test');
    makePartner(w.db, suspended.id as string).status = 'SUSPENDED';
    for (const u of [plain, suspended]) {
      await expect(w.giving.submitManual({ userId: u.id as string, email: 'x' }, { amount: 1000, givenOn: new Date().toISOString(), purpose: 'GENERAL', method: 'CASH' })).rejects.toThrow(ForbiddenException);
    }
    expect(records(w)).toHaveLength(0);
  });

  it('correction request -> resubmission -> verification, with every step audited', async () => {
    const { w, finance, record, donor } = await manualGiftSetup();
    await w.giving.review(finance.id as string, record.id, 'REQUEST_CORRECTION', 'Wrong amount');
    await expect(w.giving.resubmitManual({ userId: 'someone-else', email: 'x' }, record.id, { amount: 1, givenOn: new Date().toISOString(), purpose: 'GENERAL', method: 'CASH' })).rejects.toThrow();
    await w.giving.resubmitManual({ userId: donor.id as string, email: 'd' }, record.id, { amount: 2000, givenOn: new Date().toISOString(), purpose: 'GENERAL', method: 'BANK_TRANSFER' });
    expect(stored(w, record.id)).toMatchObject({ status: 'PENDING_VERIFICATION', reviewNotes: null });
    await w.giving.review(finance.id as string, record.id, 'VERIFY');
    expect(auditActions(w)).toEqual(['giving.manual_request_correction', 'giving.manual_resubmitted', 'giving.manual_verify']);
  });

  it('resubmission is only possible while a correction is requested', async () => {
    const { w, record, donor } = await manualGiftSetup();
    await expect(w.giving.resubmitManual({ userId: donor.id as string, email: 'd' }, record.id, { amount: 2000, givenOn: new Date().toISOString(), purpose: 'GENERAL', method: 'CASH' })).rejects.toThrow(ConflictException);
  });
});

describe('financial corrections', () => {
  it('require a reason, and record previous values, new values and the reason in the audit log', async () => {
    const { w, finance, record } = await manualGiftSetup();
    await expect(w.giving.correct(finance.id as string, record.id, { reason: '   ', notes: 'x' })).rejects.toThrow(BadRequestException);
    expect(auditActions(w)).toHaveLength(0);

    await w.giving.correct(finance.id as string, record.id, { reason: 'Donor sent a corrected teller', amount: 3000 });
    const entry = w.db.all('auditLog').find((a) => a.action === 'giving.record_corrected')!;
    expect(entry).toMatchObject({ actorId: finance.id, entityId: record.id, metadata: { reason: 'Donor sent a corrected teller' } });
    expect(Number(entry.previousState.amount)).toBe(2500);
    expect(Number(entry.newState.amount)).toBe(3000);
    expect(stored(w, record.id).amount).toBe(3000);
  });

  it('if the audit entry cannot be written the correction is rolled back and the old value stands', async () => {
    const { w, finance, record } = await manualGiftSetup();
    w.db.failNext = auditDown();
    await expect(w.giving.correct(finance.id as string, record.id, { reason: 'typo', amount: 9999 })).rejects.toThrow('audit store unavailable');
    expect(stored(w, record.id).amount).toBe(2500);
    expect(auditActions(w)).toHaveLength(0);
  });

  it('provider-confirmed amounts and dates can never be changed', async () => {
    const { w, finance } = await manualGiftSetup();
    const electronic = w.db.seed('givingRecord', { source: 'ELECTRONIC', status: 'VERIFIED', amount: 5000, purpose: 'GENERAL', method: 'ONLINE', givenOn: new Date() });
    await expect(w.giving.correct(finance.id as string, electronic.id as string, { reason: 'x', amount: 6000 })).rejects.toThrow('cannot be changed'); // a valid amount, refused because the provider confirmed it
    await expect(w.giving.correct(finance.id as string, electronic.id as string, { reason: 'x', givenOn: new Date().toISOString() })).rejects.toThrow('cannot be changed');
    expect(w.db.all('givingRecord').find((r) => r.id === electronic.id)!.amount).toBe(5000);
    await expect(w.giving.correct(finance.id as string, electronic.id as string, { reason: 'recategorise', purpose: 'PARTNERSHIP' })).resolves.toMatchObject({ purpose: 'PARTNERSHIP' });
  });
});

describe('payment settlement is atomic with audit and notification', () => {
  it('a failing notification write also rolls the whole settlement back', async () => {
    const w = makeWorld();
    const donor = seedUser(w.db, 'don@x.test');
    const intent = w.db.seed('givingIntent', { userId: donor.id, donorEmail: 'don@x.test', amount: 5000, purpose: 'GENERAL', reference: 'R-1' });
    w.db.seed('paymentTransaction', { intentId: intent.id, provider: 'paystack', providerReference: 'R-1', amount: 5000 });
    w.db.failNext = { model: 'notification', error: new Error('notifications down') };
    await expect(w.giving.settleCharge('R-1', { status: 'success', amount: 500000, currency: 'NGN' }, 'test')).rejects.toThrow('notifications down');
    expect(records(w)).toHaveLength(0);
    expect(w.db.all('paymentTransaction')[0].status).toBe('PENDING');
    const ok = await w.giving.settleCharge('R-1', { status: 'success', amount: 500000, currency: 'NGN' }, 'test');
    expect(ok.outcome).toBe('SUCCESS');
    expect(w.db.all('notification')).toHaveLength(1);
  });

  it('a guest gift (no account) is recorded without a notification and without creating a partner or user', async () => {
    const w = makeWorld();
    const intent = w.db.seed('givingIntent', { userId: null, donorEmail: 'guest@x.test', amount: 1000, purpose: 'GENERAL', reference: 'R-2' });
    w.db.seed('paymentTransaction', { intentId: intent.id, provider: 'paystack', providerReference: 'R-2', amount: 1000 });
    await w.giving.settleCharge('R-2', { status: 'success', amount: 100000, currency: 'NGN' }, 'test');
    expect(records(w)).toHaveLength(1);
    expect(records(w)[0].donorUserId).toBeNull();
    expect(w.db.all('partner')).toHaveLength(0);
    expect(w.db.all('user')).toHaveLength(0);
  });

  it('giving by a registered user does not make them a partner, and a partner keeps their partner link', async () => {
    const w = makeWorld();
    const plain = seedUser(w.db, 'plain@x.test');
    const intent = w.db.seed('givingIntent', { userId: plain.id, donorEmail: 'plain@x.test', amount: 1000, purpose: 'GENERAL', reference: 'R-3' });
    w.db.seed('paymentTransaction', { intentId: intent.id, provider: 'paystack', providerReference: 'R-3', amount: 1000 });
    await w.giving.settleCharge('R-3', { status: 'success', amount: 100000, currency: 'NGN' }, 'test');
    expect(w.db.all('partner')).toHaveLength(0);
    expect(records(w)[0].partnerId).toBeNull();
  });
});
