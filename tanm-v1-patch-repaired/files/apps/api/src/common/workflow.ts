import { BadRequestException, ConflictException } from '@nestjs/common';
import type { ContentStatus } from './constants.js';

const TRANSITIONS: Record<ContentStatus, ContentStatus[]> = {
  DRAFT: ['IN_REVIEW', 'PUBLISHED', 'ARCHIVED'],
  IN_REVIEW: ['DRAFT', 'APPROVED', 'PUBLISHED', 'ARCHIVED'],
  APPROVED: ['DRAFT', 'PUBLISHED', 'ARCHIVED'],
  PUBLISHED: ['DRAFT', 'ARCHIVED'],
  ARCHIVED: ['DRAFT'],
};

export function assertContentTransition(from: string, to: string): void {
  const allowed = TRANSITIONS[from as ContentStatus];
  if (!allowed) throw new BadRequestException(`Unknown content status ${from}`);
  if (!allowed.includes(to as ContentStatus)) {
    throw new ConflictException(`Cannot change status from ${from} to ${to}`);
  }
}

/**
 * Sensitive content (involving minors, or testimonies) must carry confirmed consent
 * before it can be approved or published.
 */
export function assertConsentForPublication(
  item: { involvesMinors?: boolean | null; consentConfirmed?: boolean | null },
  to: string,
  alwaysRequireConsent = false,
): void {
  if (to !== 'APPROVED' && to !== 'PUBLISHED') return;
  if ((item.involvesMinors || alwaysRequireConsent) && !item.consentConfirmed) {
    throw new BadRequestException('Consent must be confirmed before this content can be approved or published');
  }
}
