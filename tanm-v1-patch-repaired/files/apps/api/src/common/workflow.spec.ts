import { describe, expect, it } from 'vitest';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { assertConsentForPublication, assertContentTransition } from './workflow.js';

describe('content workflow', () => {
  it('allows the normal editorial path', () => {
    expect(() => assertContentTransition('DRAFT', 'IN_REVIEW')).not.toThrow();
    expect(() => assertContentTransition('IN_REVIEW', 'APPROVED')).not.toThrow();
    expect(() => assertContentTransition('APPROVED', 'PUBLISHED')).not.toThrow();
    expect(() => assertContentTransition('PUBLISHED', 'ARCHIVED')).not.toThrow();
  });
  it('blocks invalid jumps', () => {
    expect(() => assertContentTransition('ARCHIVED', 'PUBLISHED')).toThrow(ConflictException);
    expect(() => assertContentTransition('PUBLISHED', 'APPROVED')).toThrow(ConflictException);
  });
  it('rejects unknown source statuses', () => {
    expect(() => assertContentTransition('WEIRD', 'DRAFT')).toThrow(BadRequestException);
  });
});

describe('consent for sensitive content', () => {
  it('blocks publishing content involving minors without confirmed consent', () => {
    expect(() => assertConsentForPublication({ involvesMinors: true, consentConfirmed: false }, 'PUBLISHED')).toThrow(BadRequestException);
    expect(() => assertConsentForPublication({ involvesMinors: true, consentConfirmed: true }, 'PUBLISHED')).not.toThrow();
  });
  it('always requires consent for testimonies', () => {
    expect(() => assertConsentForPublication({ involvesMinors: false, consentConfirmed: false }, 'APPROVED', true)).toThrow(BadRequestException);
  });
  it('does not block moves that are not approval or publication', () => {
    expect(() => assertConsentForPublication({ involvesMinors: true, consentConfirmed: false }, 'DRAFT')).not.toThrow();
    expect(() => assertConsentForPublication({ involvesMinors: true, consentConfirmed: false }, 'IN_REVIEW')).not.toThrow();
  });
});
