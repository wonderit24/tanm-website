export interface InitializeInput {
  email: string;
  amountKobo: number;
  currency: string;
  reference: string;
  callbackUrl: string;
  metadata?: Record<string, unknown>;
}

export interface InitializeResult {
  authorizationUrl: string;
}

export interface VerifiedCharge {
  status: string;
  amount: number;
  currency: string;
  channel?: string;
  paidAt?: string;
  reference: string;
}

/** Seam for swapping payment providers. Only Paystack is implemented in V1. */
export interface PaymentProvider {
  readonly name: string;
  readonly isConfigured: boolean;
  initialize(input: InitializeInput): Promise<InitializeResult>;
  verify(reference: string): Promise<VerifiedCharge>;
  verifyWebhookSignature(rawBody: Buffer, signature: string | undefined): boolean;
}

export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');
