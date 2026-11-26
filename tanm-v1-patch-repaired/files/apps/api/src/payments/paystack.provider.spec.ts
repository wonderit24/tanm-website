import { describe, expect, it } from 'vitest';
import { createHmac } from 'node:crypto';
import { isValidPaystackSignature } from './paystack.provider.js';

describe('isValidPaystackSignature', () => {
  const secret = 'sk_test_example_secret';
  const body = Buffer.from(JSON.stringify({ event: 'charge.success', data: { reference: 'abc' } }));
  const sign = (b: Buffer, s = secret) => createHmac('sha512', s).update(b).digest('hex');

  it('accepts a correctly signed body', () => {
    expect(isValidPaystackSignature(secret, body, sign(body))).toBe(true);
  });
  it('rejects a tampered body', () => {
    expect(isValidPaystackSignature(secret, Buffer.from('{"event":"charge.success","data":{"reference":"evil"}}'), sign(body))).toBe(false);
  });
  it('rejects a signature made with another secret', () => {
    expect(isValidPaystackSignature(secret, body, sign(body, 'other'))).toBe(false);
  });
  it('rejects missing signature or missing secret', () => {
    expect(isValidPaystackSignature(secret, body, undefined)).toBe(false);
    expect(isValidPaystackSignature('', body, sign(body, ''))).toBe(false);
  });
  it('rejects wrong-length signatures without throwing', () => {
    expect(isValidPaystackSignature(secret, body, 'abc')).toBe(false);
  });
});
