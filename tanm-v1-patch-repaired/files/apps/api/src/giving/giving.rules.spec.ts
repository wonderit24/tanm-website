import { describe, expect, it } from 'vitest';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  assertGiftAmount, assertGivenOnNotFuture, assertReviewAllowed, evaluateCharge, formatReceiptNumber, toKobo,
} from './giving.rules.js';

describe('evaluateCharge (trusted provider confirmation)', () => {
  const expected = { amount: 5000, currency: 'NGN' };

  it('accepts a success whose amount and currency match', () => {
    expect(evaluateCharge(expected, { status: 'success', amount: 500000, currency: 'NGN' })).toBe('SUCCESS');
  });
  it('flags a success with a different amount instead of recording it', () => {
    expect(evaluateCharge(expected, { status: 'success', amount: 100, currency: 'NGN' })).toBe('MISMATCH');
  });
  it('flags a success in a different currency', () => {
    expect(evaluateCharge(expected, { status: 'success', amount: 500000, currency: 'USD' })).toBe('MISMATCH');
  });
  it('flags a success with no amount at all', () => {
    expect(evaluateCharge(expected, { status: 'success' })).toBe('MISMATCH');
  });
  it('treats failed/abandoned as FAILED', () => {
    expect(evaluateCharge(expected, { status: 'failed' })).toBe('FAILED');
    expect(evaluateCharge(expected, { status: 'abandoned' })).toBe('FAILED');
  });
  it('leaves unknown statuses pending', () => {
    expect(evaluateCharge(expected, { status: 'ongoing' })).toBe('PENDING');
  });
  it('handles decimal amounts without float drift', () => {
    expect(toKobo('1234.56')).toBe(123456);
    expect(evaluateCharge({ amount: '1234.56', currency: 'NGN' }, { status: 'success', amount: 123456, currency: 'ngn' })).toBe('SUCCESS');
  });
});

describe('gift input rules', () => {
  it('rejects amounts outside the allowed range or with extra decimals', () => {
    expect(() => assertGiftAmount(10)).toThrow(BadRequestException);
    expect(() => assertGiftAmount(1e12)).toThrow(BadRequestException);
    expect(() => assertGiftAmount(500.555)).toThrow(BadRequestException);
    expect(() => assertGiftAmount(Number.NaN)).toThrow(BadRequestException);
    expect(() => assertGiftAmount(500.5)).not.toThrow();
  });
  it('rejects dates far in the future', () => {
    const now = new Date('2026-06-15T12:00:00Z');
    expect(() => assertGivenOnNotFuture(new Date('2026-06-20T00:00:00Z'), now)).toThrow(BadRequestException);
    expect(() => assertGivenOnNotFuture(new Date('2026-06-15T00:00:00Z'), now)).not.toThrow();
    expect(() => assertGivenOnNotFuture(new Date('not a date'), now)).toThrow(BadRequestException);
  });
  it('formats receipt numbers with zero padding', () => {
    expect(formatReceiptNumber(2026, 7)).toBe('TANM-2026-000007');
  });
});

describe('assertReviewAllowed (manual giving review)', () => {
  const base = { source: 'MANUAL', status: 'PENDING_VERIFICATION', submittedById: 'donor-1', donorUserId: 'donor-1' };

  it('lets a different reviewer verify a pending manual record', () => {
    expect(() => assertReviewAllowed(base, 'finance-1', 'VERIFY')).not.toThrow();
  });
  it('blocks self-verification (separation of duties)', () => {
    expect(() => assertReviewAllowed(base, 'donor-1', 'VERIFY')).toThrow(ForbiddenException);
  });
  it('refuses to review electronic records', () => {
    expect(() => assertReviewAllowed({ ...base, source: 'ELECTRONIC' }, 'finance-1', 'VERIFY')).toThrow(BadRequestException);
  });
  it('does not allow re-verifying a verified record', () => {
    expect(() => assertReviewAllowed({ ...base, status: 'VERIFIED' }, 'finance-1', 'VERIFY')).toThrow(BadRequestException);
  });
  it('requires notes to reject or request correction', () => {
    expect(() => assertReviewAllowed(base, 'finance-1', 'REJECT')).toThrow(BadRequestException);
    expect(() => assertReviewAllowed(base, 'finance-1', 'REQUEST_CORRECTION', '   ')).toThrow(BadRequestException);
    expect(() => assertReviewAllowed(base, 'finance-1', 'REJECT', 'Reference does not match')).not.toThrow();
  });
  it('allows rejecting a record awaiting correction', () => {
    expect(() => assertReviewAllowed({ ...base, status: 'CORRECTION_REQUESTED' }, 'finance-1', 'REJECT', 'No reply')).not.toThrow();
  });
});
