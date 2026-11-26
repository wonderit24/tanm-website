import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { MAX_GIFT, MIN_GIFT } from '../common/constants.js';

export type ChargeDecision = 'SUCCESS' | 'FAILED' | 'PENDING' | 'MISMATCH';

export interface ProviderChargeData {
  status?: string;
  amount?: number; // minor units (kobo)
  currency?: string;
}

export const toKobo = (amount: { toString(): string } | number): number =>
  Math.round(Number(amount.toString()) * 100);

/**
 * Decides what a provider-confirmed charge means for our stored transaction.
 * A "success" only counts if amount AND currency match what we expected; otherwise it is
 * flagged for investigation and NO giving record is created.
 */
export function evaluateCharge(
  expected: { amount: { toString(): string } | number; currency: string },
  data: ProviderChargeData,
): ChargeDecision {
  const status = (data.status ?? '').toLowerCase();
  if (status === 'success') {
    const sameAmount = typeof data.amount === 'number' && data.amount === toKobo(expected.amount);
    const sameCurrency = (data.currency ?? '').toUpperCase() === expected.currency.toUpperCase();
    return sameAmount && sameCurrency ? 'SUCCESS' : 'MISMATCH';
  }
  if (['failed', 'abandoned', 'reversed', 'declined'].includes(status)) return 'FAILED';
  return 'PENDING';
}

export function assertGiftAmount(amount: number): void {
  if (!Number.isFinite(amount) || amount < MIN_GIFT || amount > MAX_GIFT) {
    throw new BadRequestException(`Amount must be between ${MIN_GIFT} and ${MAX_GIFT}`);
  }
  if (Math.round(amount * 100) / 100 !== amount) {
    throw new BadRequestException('Amount cannot have more than two decimal places');
  }
}

export function assertGivenOnNotFuture(date: Date, now = new Date()): void {
  if (Number.isNaN(date.getTime())) throw new BadRequestException('Invalid date');
  const endOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999));
  endOfToday.setUTCDate(endOfToday.getUTCDate() + 1); // tolerate timezone differences of up to a day
  if (date.getTime() > endOfToday.getTime()) throw new BadRequestException('Date of giving cannot be in the future');
}

export function formatReceiptNumber(year: number, sequence: number): string {
  return `TANM-${year}-${String(sequence).padStart(6, '0')}`;
}

export type ReviewAction = 'VERIFY' | 'REJECT' | 'REQUEST_CORRECTION';

/**
 * Rules for a reviewer acting on a manually submitted record:
 *  - only MANUAL records are reviewed (electronic records are confirmed by the provider);
 *  - the reviewer must not be the person who submitted or donated it (separation of duties);
 *  - rejecting or requesting correction requires notes.
 */
export function assertReviewAllowed(
  record: { source: string; status: string; submittedById: string | null; donorUserId: string | null },
  reviewerId: string,
  action: ReviewAction,
  notes?: string,
): void {
  if (record.source !== 'MANUAL') throw new BadRequestException('Only manually recorded gifts are reviewed');
  if (record.submittedById === reviewerId || record.donorUserId === reviewerId) {
    throw new ForbiddenException('You cannot verify or reject your own giving record');
  }
  const allowedFrom: Record<ReviewAction, string[]> = {
    VERIFY: ['PENDING_VERIFICATION'],
    REQUEST_CORRECTION: ['PENDING_VERIFICATION'],
    REJECT: ['PENDING_VERIFICATION', 'CORRECTION_REQUESTED'],
  };
  if (!allowedFrom[action].includes(record.status)) {
    throw new BadRequestException(`Cannot ${action.toLowerCase().replace('_', ' ')} a record that is ${record.status}`);
  }
  if ((action === 'REJECT' || action === 'REQUEST_CORRECTION') && !notes?.trim()) {
    throw new BadRequestException('Notes are required to reject or request a correction');
  }
}
