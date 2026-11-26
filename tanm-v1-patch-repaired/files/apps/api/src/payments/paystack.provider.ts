import { BadGatewayException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { InitializeInput, InitializeResult, PaymentProvider, VerifiedCharge } from './payment-provider.js';

const BASE = 'https://api.paystack.co';

/** Pure helper so the signature rule can be unit-tested without a network or config. */
export function isValidPaystackSignature(secret: string, rawBody: Buffer, signature: string | undefined): boolean {
  if (!secret || !signature) return false;
  const expected = createHmac('sha512', secret).update(rawBody).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

@Injectable()
export class PaystackProvider implements PaymentProvider {
  readonly name = 'paystack';

  constructor(private readonly config: ConfigService) {}

  private get secret(): string {
    return this.config.get<string>('PAYSTACK_SECRET_KEY') ?? '';
  }

  get isConfigured(): boolean {
    return this.secret.length > 0;
  }

  private async call<T>(path: string, init?: RequestInit): Promise<T> {
    if (!this.isConfigured) throw new ServiceUnavailableException('Online giving is not configured yet');
    let res: Response;
    try {
      res = await fetch(`${BASE}${path}`, {
        ...init,
        headers: { Authorization: `Bearer ${this.secret}`, 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new BadGatewayException('The payment provider could not be reached');
    }
    const body = (await res.json().catch(() => null)) as { status?: boolean; message?: string; data?: T } | null;
    if (!res.ok || !body?.status || !body.data) {
      throw new BadGatewayException(body?.message ?? 'The payment provider returned an error');
    }
    return body.data;
  }

  async initialize(input: InitializeInput): Promise<InitializeResult> {
    const data = await this.call<{ authorization_url: string }>('/transaction/initialize', {
      method: 'POST',
      body: JSON.stringify({
        email: input.email,
        amount: input.amountKobo,
        currency: input.currency,
        reference: input.reference,
        callback_url: input.callbackUrl,
        metadata: input.metadata,
      }),
    });
    return { authorizationUrl: data.authorization_url };
  }

  async verify(reference: string): Promise<VerifiedCharge> {
    const data = await this.call<{ status: string; amount: number; currency: string; channel?: string; paid_at?: string; reference: string }>(
      `/transaction/verify/${encodeURIComponent(reference)}`,
    );
    return { status: data.status, amount: data.amount, currency: data.currency, channel: data.channel, paidAt: data.paid_at, reference: data.reference };
  }

  verifyWebhookSignature(rawBody: Buffer, signature: string | undefined): boolean {
    return isValidPaystackSignature(this.secret, rawBody, signature);
  }
}
