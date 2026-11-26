import { describe, expect, it } from 'vitest';
import { BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import {
  auditActions, charge, makeWorld, receipts, records, seedPendingPayment, seedUser, webhookBody,
} from '../../test/support/world.js';

const event = (w: ReturnType<typeof makeWorld>, key: string) => w.db.all('paymentWebhookEvent').find((e) => e.eventKey === key)!;

describe('Paystack webhook: signature', () => {
  it('rejects an invalid signature before anything is stored', async () => {
    const w = makeWorld();
    seedPendingPayment(w.db);
    w.provider.verifyWebhookSignature.mockReturnValue(false);
    await expect(w.giving.handleWebhook(webhookBody('x', 1), 'bad')).rejects.toThrow(UnauthorizedException);
    expect(w.db.all('paymentWebhookEvent')).toHaveLength(0);
    expect(records(w)).toHaveLength(0);
  });
  it('rejects a missing raw body', async () => {
    const w = makeWorld();
    await expect(w.giving.handleWebhook(undefined, 'sig')).rejects.toThrow(UnauthorizedException);
  });
  it('rejects a signed but malformed payload', async () => {
    const w = makeWorld();
    await expect(w.giving.handleWebhook(Buffer.from('not json'), 'sig')).rejects.toThrow(BadRequestException);
  });
});

describe('Paystack webhook: settlement', () => {
  it('a successful payment creates exactly one VERIFIED record, one receipt, and a PROCESSED event', async () => {
    const w = makeWorld();
    const { reference, tx } = seedPendingPayment(w.db);
    w.provider.verify.mockResolvedValue(charge(reference, 5000));
    await w.giving.handleWebhook(webhookBody(reference, 1), 'sig');

    expect(records(w)).toHaveLength(1);
    expect(records(w)[0]).toMatchObject({ source: 'ELECTRONIC', status: 'VERIFIED', transactionId: tx.id, method: 'ONLINE' });
    expect(receipts(w)).toHaveLength(1);
    expect(w.db.all('paymentTransaction')[0].status).toBe('SUCCESS');
    expect(event(w, 'paystack:charge.success:1')).toMatchObject({ status: 'PROCESSED', outcome: 'SUCCESS', attempts: 1 });
    expect(auditActions(w)).toContain('giving.electronic_recorded');
  });

  it('uses the provider verification result, not the webhook body (a lying payload cannot create a gift)', async () => {
    const w = makeWorld();
    const { reference } = seedPendingPayment(w.db, { amount: 5000 });
    // body claims the right amount; Paystack's verify endpoint says only 100 kobo was paid
    const lying = Buffer.from(JSON.stringify({ event: 'charge.success', data: { id: 9, reference, status: 'success', amount: 500000, currency: 'NGN' } }));
    w.provider.verify.mockResolvedValue(charge(reference, 1));
    await w.giving.handleWebhook(lying, 'sig');
    expect(records(w)).toHaveLength(0);
    expect(w.db.all('paymentTransaction')[0].status).toBe('FLAGGED');
  });

  it('flags a wrong amount and never recognises it', async () => {
    const w = makeWorld();
    const { reference } = seedPendingPayment(w.db, { amount: 5000 });
    w.provider.verify.mockResolvedValue(charge(reference, 100));
    await w.giving.handleWebhook(webhookBody(reference, 2), 'sig');
    expect(records(w)).toHaveLength(0);
    expect(receipts(w)).toHaveLength(0);
    expect(w.db.all('paymentTransaction')[0]).toMatchObject({ status: 'FLAGGED' });
    expect(auditActions(w)).toContain('giving.payment_flagged_mismatch');
    expect(event(w, 'paystack:charge.success:2')).toMatchObject({ status: 'PROCESSED', outcome: 'MISMATCH' });
  });

  it('flags a wrong currency', async () => {
    const w = makeWorld();
    const { reference } = seedPendingPayment(w.db, { amount: 5000 });
    w.provider.verify.mockResolvedValue(charge(reference, 5000, { currency: 'USD' }));
    await w.giving.handleWebhook(webhookBody(reference, 3), 'sig');
    expect(records(w)).toHaveLength(0);
    expect(w.db.all('paymentTransaction')[0].status).toBe('FLAGGED');
  });

  it('a mismatching provider reference is treated as a processing failure (retryable), not a gift', async () => {
    const w = makeWorld();
    const { reference } = seedPendingPayment(w.db);
    w.provider.verify.mockResolvedValue(charge('SOMETHING-ELSE', 5000));
    await expect(w.giving.handleWebhook(webhookBody(reference, 4), 'sig')).rejects.toThrow('different reference');
    expect(records(w)).toHaveLength(0);
    expect(event(w, 'paystack:charge.success:4').status).toBe('FAILED');
  });

  it('a failed payment is recorded as FAILED, not as giving; a LATER successful retry of the same payment still settles', async () => {
    const w = makeWorld();
    const { reference } = seedPendingPayment(w.db);
    w.provider.verify.mockResolvedValue(charge(reference, 5000, { status: 'failed' }));
    await w.giving.handleWebhook(webhookBody(reference, 5), 'sig');
    expect(records(w)).toHaveLength(0);
    expect(w.db.all('paymentTransaction')[0].status).toBe('FAILED');

    w.provider.verify.mockResolvedValue(charge(reference, 5000)); // customer retried on the same link and paid
    await w.giving.handleWebhook(webhookBody(reference, 6), 'sig');
    expect(records(w)).toHaveLength(1);
    expect(w.db.all('paymentTransaction')[0].status).toBe('SUCCESS');
    expect(w.db.all('givingIntent')[0].status).toBe('COMPLETED');
  });

  it('a payment still pending at the provider is NOT recognised and the delivery fails so it is retried', async () => {
    const w = makeWorld();
    const { reference } = seedPendingPayment(w.db);
    w.provider.verify.mockResolvedValue(charge(reference, 5000, { status: 'ongoing' }));
    await expect(w.giving.handleWebhook(webhookBody(reference, 7), 'sig')).rejects.toThrow(ConflictException);
    expect(records(w)).toHaveLength(0);
    expect(event(w, 'paystack:charge.success:7').status).toBe('FAILED');
  });

  it('acknowledges (without retry) a reference that is not ours, and events we do not act on', async () => {
    const w = makeWorld();
    await w.giving.handleWebhook(webhookBody('NOT-OURS', 10), 'sig');
    expect(event(w, 'paystack:charge.success:10')).toMatchObject({ status: 'PROCESSED', outcome: 'UNKNOWN_REFERENCE' });
    expect(w.provider.verify).not.toHaveBeenCalled();
    await w.giving.handleWebhook(webhookBody('x', 11, 'transfer.success'), 'sig');
    expect(event(w, 'paystack:transfer.success:11')).toMatchObject({ status: 'PROCESSED', outcome: 'IGNORED' });
  });
});

describe('Paystack webhook: duplicates, concurrency, retry', () => {
  it('a duplicate delivery of a processed event is acknowledged and does nothing', async () => {
    const w = makeWorld();
    const { reference } = seedPendingPayment(w.db);
    w.provider.verify.mockResolvedValue(charge(reference, 5000));
    await w.giving.handleWebhook(webhookBody(reference, 1), 'sig');
    const again = await w.giving.handleWebhook(webhookBody(reference, 1), 'sig');
    expect(again).toEqual({ received: true, duplicate: true });
    expect(records(w)).toHaveLength(1);
    expect(receipts(w)).toHaveLength(1);
    expect(w.provider.verify).toHaveBeenCalledTimes(1); // not even re-verified
  });

  it('the same payment delivered under a DIFFERENT event id cannot be counted twice', async () => {
    const w = makeWorld();
    const { reference } = seedPendingPayment(w.db);
    w.provider.verify.mockResolvedValue(charge(reference, 5000));
    await w.giving.handleWebhook(webhookBody(reference, 1), 'sig');
    await w.giving.handleWebhook(webhookBody(reference, 2), 'sig');
    expect(records(w)).toHaveLength(1);
    expect(event(w, 'paystack:charge.success:2').outcome).toBe('ALREADY_SETTLED');
  });

  it('many concurrent deliveries of one event create exactly one gift; the others are told to retry or see a duplicate', async () => {
    const w = makeWorld();
    const { reference } = seedPendingPayment(w.db);
    w.provider.verify.mockResolvedValue(charge(reference, 5000));
    const results = await Promise.allSettled(Array.from({ length: 8 }, () => w.giving.handleWebhook(webhookBody(reference, 1), 'sig')));
    expect(records(w)).toHaveLength(1);
    expect(receipts(w)).toHaveLength(1);
    expect(results.some((r) => r.status === 'fulfilled')).toBe(true);
    for (const r of results) if (r.status === 'rejected') expect(r.reason).toBeInstanceOf(ConflictException);
    expect(event(w, 'paystack:charge.success:1').status).toBe('PROCESSED');
  });

  it('webhook and the browser-return verification racing on one payment settle it once', async () => {
    const w = makeWorld();
    const { reference } = seedPendingPayment(w.db);
    w.provider.verify.mockResolvedValue(charge(reference, 5000));
    await Promise.all([w.giving.handleWebhook(webhookBody(reference, 1), 'sig'), w.giving.confirmByReference(reference), w.giving.confirmByReference(reference)]);
    expect(records(w)).toHaveLength(1);
    expect(receipts(w)).toHaveLength(1);
    const status = await w.giving.confirmByReference(reference);
    expect(status).toMatchObject({ status: 'SUCCESS', receiptNumber: expect.any(String) });
  });

  it('a failed attempt leaves the event FAILED and an error response; the redelivery then completes it', async () => {
    const w = makeWorld();
    const { reference } = seedPendingPayment(w.db);
    w.provider.verify.mockRejectedValueOnce(new Error('network down'));
    w.provider.verify.mockResolvedValue(charge(reference, 5000));

    await expect(w.giving.handleWebhook(webhookBody(reference, 1), 'sig')).rejects.toThrow('network down');
    expect(event(w, 'paystack:charge.success:1')).toMatchObject({ status: 'FAILED', lastError: 'network down' });
    expect(records(w)).toHaveLength(0);

    await w.giving.handleWebhook(webhookBody(reference, 1), 'sig');
    expect(records(w)).toHaveLength(1);
    expect(event(w, 'paystack:charge.success:1')).toMatchObject({ status: 'PROCESSED', attempts: 2 });
  });

  it('the event is NEVER marked PROCESSED before the business transaction has succeeded', async () => {
    const w = makeWorld();
    const { reference } = seedPendingPayment(w.db);
    w.provider.verify.mockResolvedValue(charge(reference, 5000));
    w.db.failNext = { model: 'auditLog', error: new Error('audit store unavailable') };
    await expect(w.giving.handleWebhook(webhookBody(reference, 1), 'sig')).rejects.toThrow('audit store unavailable');
    expect(event(w, 'paystack:charge.success:1').status).toBe('FAILED');
    expect(event(w, 'paystack:charge.success:1').processedAt).toBeUndefined();
  });

  it('a crash after the gift was recorded but before the event was marked processed is safe to retry', async () => {
    const w = makeWorld();
    const { reference } = seedPendingPayment(w.db);
    w.provider.verify.mockResolvedValue(charge(reference, 5000));
    const real = w.db.paymentWebhookEvent.update;
    let crashed = false;
    (w.db as any).paymentWebhookEvent.update = async (a: any) => {
      if (a.data.status === 'PROCESSED' && !crashed) { crashed = true; throw new Error('process died'); }
      return real(a);
    };
    await expect(w.giving.handleWebhook(webhookBody(reference, 1), 'sig')).rejects.toThrow('process died');
    expect(records(w)).toHaveLength(1); // the gift is committed
    await w.giving.handleWebhook(webhookBody(reference, 1), 'sig'); // provider redelivers
    expect(records(w)).toHaveLength(1); // ...and is not duplicated
    expect(event(w, 'paystack:charge.success:1').status).toBe('PROCESSED');
  });

  it('respects a live processing lease but takes over an expired one (crashed worker)', async () => {
    const w = makeWorld();
    const { reference } = seedPendingPayment(w.db);
    w.provider.verify.mockResolvedValue(charge(reference, 5000));
    const held = w.db.seed('paymentWebhookEvent', {
      provider: 'paystack', eventKey: 'paystack:charge.success:77', eventType: 'charge.success', reference, payload: {},
      status: 'PROCESSING', attempts: 1, lockedUntil: new Date(Date.now() + 60_000),
    });
    await expect(w.giving.handleWebhook(webhookBody(reference, 77), 'sig')).rejects.toThrow(ConflictException);
    expect(records(w)).toHaveLength(0);

    held.lockedUntil = new Date(Date.now() - 1_000); // worker died; lease expired
    await w.giving.handleWebhook(webhookBody(reference, 77), 'sig');
    expect(records(w)).toHaveLength(1);
    expect(held).toMatchObject({ status: 'PROCESSED', attempts: 2 });
  });
});

describe('Payment safety nets', () => {
  it('the database itself refuses a second giving record for the same payment transaction', async () => {
    const w = makeWorld();
    const { reference, tx } = seedPendingPayment(w.db);
    w.provider.verify.mockResolvedValue(charge(reference, 5000));
    await w.giving.handleWebhook(webhookBody(reference, 1), 'sig');
    await expect(w.db.givingRecord.create({ data: { transactionId: tx.id, amount: 5000, source: 'ELECTRONIC', givenOn: new Date(), purpose: 'GENERAL', method: 'ONLINE' } })).rejects.toMatchObject({ code: 'P2002' });
  });

  it('an unconfirmed payment is not recognised giving', async () => {
    const w = makeWorld();
    const user = seedUser(w.db, 'a@x.test');
    seedPendingPayment(w.db, { userId: user.id as string });
    expect(records(w)).toHaveLength(0);
    await expect(w.giving.statement(user.id as string, new Date().getUTCFullYear())).resolves.toMatchObject({ total: '0.00', count: 0 });
  });

  it('persists the intent and a PENDING transaction BEFORE contacting the provider', async () => {
    const w = makeWorld();
    let seenAtInitialise: { tx: number; status?: string } | null = null;
    w.provider.initialize.mockImplementation(async (i: { reference: string }) => {
      const tx = w.db.all('paymentTransaction');
      seenAtInitialise = { tx: tx.length, status: tx[0]?.status };
      return { authorizationUrl: `https://checkout.test/${i.reference}` };
    });
    const res = await w.giving.startOnlineGift(null, { amount: 7500, purpose: 'GENERAL', donorEmail: 'Guest@X.test' });
    expect(seenAtInitialise).toEqual({ tx: 1, status: 'PENDING' });
    expect(res.authorizationUrl).toContain(res.reference);
    expect(w.db.all('givingIntent')[0]).toMatchObject({ status: 'PAYMENT_STARTED', donorEmail: 'guest@x.test' });
    expect(w.db.all('paymentTransaction')[0].authorizationUrl).toBe(res.authorizationUrl);
    expect(records(w)).toHaveLength(0); // starting a payment never records giving
    expect(w.db.all('partner')).toHaveLength(0); // ...and never creates a partner
  });

  it('marks the payment FAILED if the provider cannot start it, and refuses when the provider is not configured', async () => {
    const w = makeWorld();
    w.provider.initialize.mockRejectedValue(new Error('provider down'));
    await expect(w.giving.startOnlineGift(null, { amount: 7500, purpose: 'GENERAL', donorEmail: 'a@x.test' })).rejects.toThrow('provider down');
    expect(w.db.all('paymentTransaction')[0].status).toBe('FAILED');
    expect(w.db.all('givingIntent')[0].status).toBe('FAILED');

    const w2 = makeWorld();
    w2.provider.isConfigured = false;
    await expect(w2.giving.startOnlineGift(null, { amount: 7500, purpose: 'GENERAL', donorEmail: 'a@x.test' })).rejects.toThrow(BadRequestException);
    expect(w2.db.all('givingIntent')).toHaveLength(0);
  });

  it('validates the gift amount and purpose reference server-side', async () => {
    const w = makeWorld();
    await expect(w.giving.startOnlineGift(null, { amount: 5, purpose: 'GENERAL', donorEmail: 'a@x.test' })).rejects.toThrow(BadRequestException);
    await expect(w.giving.startOnlineGift(null, { amount: 500, purpose: 'MINISTRY', donorEmail: 'a@x.test' })).rejects.toThrow(BadRequestException); // needs a ministry
    await expect(w.giving.startOnlineGift(null, { amount: 500, purpose: 'GENERAL', purposeRefId: 'x', donorEmail: 'a@x.test' })).rejects.toThrow(BadRequestException);
    await expect(w.giving.startOnlineGift(null, { amount: 500, purpose: 'GENERAL' })).rejects.toThrow(BadRequestException); // no email
  });
});
