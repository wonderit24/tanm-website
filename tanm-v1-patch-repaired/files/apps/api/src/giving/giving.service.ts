import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { AuditService } from '../audit/audit.service.js';
import { CURRENCY } from '../common/constants.js';
import { money } from '../common/money.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PAYMENT_PROVIDER, type PaymentProvider, type VerifiedCharge } from '../payments/payment-provider.js';
import { PrismaService } from '../prisma.service.js';
import type { AuthUser } from '../common/types.js';
import type { CorrectGivingDto, CreateIntentDto, ManualGivingDto } from './dto/giving.dto.js';
import {
  assertGiftAmount, assertGivenOnNotFuture, assertReviewAllowed, evaluateCharge,
  formatReceiptNumber, toKobo, type ReviewAction,
} from './giving.rules.js';

type Db = Prisma.TransactionClient;

/** A payment can settle from PENDING, or from FAILED (a customer may retry and succeed on the same payment link). */
export const SETTLEABLE = ['PENDING', 'FAILED'];
/** How long a webhook delivery may hold an event before another delivery may take it over (crash recovery). */
export const WEBHOOK_LEASE_MS = 2 * 60 * 1000;

const recordSelect = {
  id: true, source: true, amount: true, currency: true, givenOn: true, purpose: true, purposeRefId: true,
  method: true, reference: true, notes: true, status: true, reviewNotes: true, verifiedAt: true,
  proofAssetId: true, createdAt: true, updatedAt: true,
  receipt: { select: { id: true, number: true, issuedAt: true } },
} as const;

@Injectable()
export class GivingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
  ) {}

  // ------------------------------------------------------------------
  // Electronic giving: intent -> payment transaction -> (provider-confirmed) record -> receipt
  // ------------------------------------------------------------------

  async startOnlineGift(user: AuthUser | null, dto: CreateIntentDto) {
    if (!this.provider.isConfigured) {
      throw new BadRequestException('Online giving is not available yet. Please use another giving method or contact TANM.');
    }
    assertGiftAmount(dto.amount);
    await this.assertPurposeReference(dto.purpose, dto.purposeRefId);

    let email = dto.donorEmail?.trim().toLowerCase();
    let donorName = dto.donorName?.trim();
    if (user) {
      const account = await this.prisma.user.findUnique({ where: { id: user.userId }, select: { email: true, firstName: true, lastName: true } });
      email = account?.email;
      donorName = [account?.firstName, account?.lastName].filter(Boolean).join(' ') || undefined;
    }
    if (!email) throw new BadRequestException('An email address is required to receive your receipt');

    const reference = `TANM-${randomBytes(9).toString('hex')}`;

    // 1) Persist the intent AND a PENDING transaction BEFORE contacting the provider, so a webhook can never
    //    arrive for a reference we do not know, even if we crash right after initialisation.
    const { intentId, transactionId } = await this.prisma.$transaction(async (db) => {
      const intent = await db.givingIntent.create({
        data: {
          userId: user?.userId ?? null, donorName: donorName ?? null, donorEmail: email,
          amount: dto.amount, currency: CURRENCY, purpose: dto.purpose,
          purposeRefId: dto.purposeRefId ?? null, note: dto.note?.trim() || null, reference,
        },
      });
      const transaction = await db.paymentTransaction.create({
        data: { intentId: intent.id, provider: this.provider.name, providerReference: reference, amount: dto.amount, currency: CURRENCY },
      });
      return { intentId: intent.id, transactionId: transaction.id };
    });

    // 2) Ask the provider for a hosted checkout URL.
    const base = this.config.get<string>('WEB_APP_URL') ?? 'http://localhost:3000';
    let authorizationUrl: string;
    try {
      ({ authorizationUrl } = await this.provider.initialize({
        email, amountKobo: toKobo(dto.amount), currency: CURRENCY, reference,
        callbackUrl: `${base}/give/complete`, metadata: { intentId, purpose: dto.purpose },
      }));
    } catch (error) {
      await this.prisma.$transaction([
        this.prisma.paymentTransaction.update({ where: { id: transactionId }, data: { status: 'FAILED', failureReason: 'Could not start payment with the provider' } }),
        this.prisma.givingIntent.update({ where: { id: intentId }, data: { status: 'FAILED' } }),
      ]);
      throw error;
    }

    await this.prisma.$transaction([
      this.prisma.paymentTransaction.update({ where: { id: transactionId }, data: { authorizationUrl } }),
      this.prisma.givingIntent.update({ where: { id: intentId }, data: { status: 'PAYMENT_STARTED' } }),
    ]);
    return { reference, authorizationUrl };
  }

  /** Browser return path: we never trust the browser; we ask the provider server-to-server. */
  async confirmByReference(reference: string) {
    const tx = await this.prisma.paymentTransaction.findUnique({ where: { providerReference: reference }, select: { status: true } });
    if (!tx) throw new NotFoundException('Payment not found');
    if (SETTLEABLE.includes(tx.status)) {
      const charge = await this.provider.verify(reference);
      await this.settleCharge(reference, charge, 'verify-endpoint');
    }
    const fresh = await this.prisma.paymentTransaction.findUniqueOrThrow({
      where: { providerReference: reference },
      include: { givingRecord: { select: { receipt: { select: { number: true } } } } },
    });
    return {
      reference, status: fresh.status, amount: money(fresh.amount), currency: fresh.currency,
      receiptNumber: fresh.givingRecord?.receipt?.number ?? null,
    };
  }

  /**
   * Single, idempotent settlement path used by both the webhook and the verify endpoint.
   * `charge` must come from the provider's authoritative verification, never from a browser or raw webhook body.
   *
   * Everything that changes recognised giving (transaction state, giving record, receipt, audit entry, in-app
   * notification) happens in ONE database transaction. If any part fails, none of it is kept.
   */
  async settleCharge(reference: string, charge: Pick<VerifiedCharge, 'status' | 'amount' | 'currency' | 'channel' | 'paidAt'>, via: string) {
    const tx = await this.prisma.paymentTransaction.findUnique({ where: { providerReference: reference }, include: { intent: true } });
    if (!tx) return { outcome: 'UNKNOWN_REFERENCE' as const };
    if (!SETTLEABLE.includes(tx.status)) return { outcome: 'ALREADY_SETTLED' as const };

    const decision = evaluateCharge({ amount: tx.amount, currency: tx.currency }, charge);
    if (decision === 'PENDING') return { outcome: 'STILL_PENDING' as const };

    if (decision === 'FAILED' || decision === 'MISMATCH') {
      const reason = decision === 'MISMATCH'
        ? `Provider amount/currency did not match (provider: ${charge.amount} ${charge.currency})`
        : `Provider status: ${charge.status}`;
      await this.prisma.$transaction(async (db) => {
        // A plain FAILED can be retried by the customer, so only a first PENDING->FAILED transition is recorded.
        const claimed = await db.paymentTransaction.updateMany({
          where: { id: tx.id, status: { in: decision === 'MISMATCH' ? SETTLEABLE : ['PENDING'] } },
          data: { status: decision === 'MISMATCH' ? 'FLAGGED' : 'FAILED', failureReason: reason },
        });
        if (claimed.count !== 1) return;
        await db.givingIntent.update({ where: { id: tx.intentId }, data: { status: 'FAILED' } });
        await this.audit.recordTx(db, {
          action: decision === 'MISMATCH' ? 'giving.payment_flagged_mismatch' : 'giving.payment_failed',
          entityType: 'PaymentTransaction', entityId: tx.id, metadata: { reference, via, reason },
        });
      });
      return { outcome: decision };
    }

    // SUCCESS: provider-confirmed with matching amount and currency.
    const partner = tx.intent.userId
      ? await this.prisma.partner.findUnique({ where: { userId: tx.intent.userId }, select: { id: true } })
      : null;

    const created = await this.prisma.$transaction(async (db) => {
      const claimed = await db.paymentTransaction.updateMany({
        where: { id: tx.id, status: { in: SETTLEABLE } },
        data: {
          status: 'SUCCESS', verifiedAt: new Date(), channel: charge.channel ?? null, failureReason: null,
          paidAt: charge.paidAt ? new Date(charge.paidAt) : new Date(),
        },
      });
      if (claimed.count !== 1) return null; // a concurrent request already settled it
      const record = await db.givingRecord.create({
        data: {
          donorUserId: tx.intent.userId, partnerId: partner?.id ?? null, source: 'ELECTRONIC', transactionId: tx.id,
          amount: tx.amount, currency: tx.currency, givenOn: new Date(), purpose: tx.intent.purpose,
          purposeRefId: tx.intent.purposeRefId, method: 'ONLINE', reference: tx.providerReference,
          notes: tx.intent.note, status: 'VERIFIED', verifiedAt: new Date(),
          reviewNotes: 'Confirmed by payment provider',
        },
      });
      const receipt = await this.issueReceipt(db, record.id);
      await db.givingIntent.update({ where: { id: tx.intentId }, data: { status: 'COMPLETED' } });
      await this.audit.recordTx(db, {
        action: 'giving.electronic_recorded', entityType: 'GivingRecord', entityId: record.id,
        newState: { amount: record.amount, purpose: record.purpose, receipt: receipt.number },
        metadata: { reference, via },
      });
      const notificationId = tx.intent.userId
        ? await this.notifications.createInTx(db, {
            userId: tx.intent.userId, type: 'GIVING', title: 'Thank you for your gift',
            body: `We received your gift of ${tx.currency} ${money(tx.amount)}. Receipt ${receipt.number}.`,
            linkUrl: '/partner/giving', email: true,
          })
        : null;
      return { record, notificationId };
    });

    if (!created) return { outcome: 'ALREADY_SETTLED' as const };
    if (created.notificationId) await this.notifications.deliverEmails([created.notificationId]); // after commit
    return { outcome: 'SUCCESS' as const, recordId: created.record.id };
  }

  /**
   * Paystack webhook. Reliability rules:
   *  - signature is verified against the ORIGINAL raw body before anything is stored;
   *  - each delivery is stored once (unique eventKey) with a processing state;
   *  - an event is marked PROCESSED only AFTER its business transaction has succeeded;
   *  - a failed attempt becomes FAILED and we answer with an error, so Paystack redelivers and we retry;
   *  - a duplicate of an already PROCESSED event is acknowledged without side effects;
   *  - concurrent deliveries are serialised by an atomic claim (status + lease), so only one runs;
   *  - the amount/status we act on come from Paystack's verify endpoint, not from the webhook body.
   */
  async handleWebhook(rawBody: Buffer | undefined, signature: string | undefined) {
    if (!rawBody || !this.provider.verifyWebhookSignature(rawBody, signature)) {
      throw new UnauthorizedException('Invalid signature');
    }
    let payload: { event?: string; data?: { id?: number | string; reference?: string } };
    try {
      payload = JSON.parse(rawBody.toString('utf8'));
    } catch {
      throw new BadRequestException('Invalid payload');
    }
    const event = payload.event ?? 'unknown';
    const data = payload.data ?? {};
    const reference = typeof data.reference === 'string' ? data.reference : null;
    const eventKey = `${this.provider.name}:${event}:${data.id ?? reference ?? 'na'}`;

    try {
      await this.prisma.paymentWebhookEvent.create({
        data: { provider: this.provider.name, eventKey, eventType: event, reference, payload: payload as never },
      });
    } catch (error) {
      if ((error as { code?: string }).code !== 'P2002') throw error; // P2002 = we already stored this delivery
    }

    // Atomic claim: only one delivery may process an event, and only if it is not already PROCESSED.
    const now = new Date();
    const claim = await this.prisma.paymentWebhookEvent.updateMany({
      where: {
        eventKey,
        OR: [{ status: 'RECEIVED' }, { status: 'FAILED' }, { status: 'PROCESSING', lockedUntil: { lt: now } }],
      },
      data: { status: 'PROCESSING', attempts: { increment: 1 }, lockedUntil: new Date(now.getTime() + WEBHOOK_LEASE_MS), lastError: null },
    });
    if (claim.count === 0) {
      const existing = await this.prisma.paymentWebhookEvent.findUnique({ where: { eventKey }, select: { status: true } });
      if (existing?.status === 'PROCESSED') return { received: true, duplicate: true };
      // Another delivery currently holds the lease. Answer non-2xx so the provider retries after it finishes or expires.
      throw new ConflictException('This event is being processed; retry later');
    }

    try {
      const outcome = await this.processWebhookEvent(event, reference);
      await this.prisma.paymentWebhookEvent.update({
        where: { eventKey },
        data: { status: 'PROCESSED', processedAt: new Date(), outcome, lockedUntil: null, lastError: null },
      });
      return { received: true };
    } catch (error) {
      await this.prisma.paymentWebhookEvent
        .update({ where: { eventKey }, data: { status: 'FAILED', lockedUntil: null, lastError: String((error as Error)?.message ?? error).slice(0, 500) } })
        .catch(() => undefined);
      throw error; // non-2xx: the provider will redeliver and the retry resumes this event
    }
  }

  private async processWebhookEvent(event: string, reference: string | null): Promise<string> {
    if (event !== 'charge.success') return 'IGNORED';
    if (!reference) return 'IGNORED_NO_REFERENCE';
    const known = await this.prisma.paymentTransaction.findUnique({ where: { providerReference: reference }, select: { id: true } });
    if (!known) return 'UNKNOWN_REFERENCE'; // not ours (e.g. another product on the same Paystack account): acknowledge, no retry

    const verified = await this.provider.verify(reference); // authoritative; a thrown error means "retry later"
    if (verified.reference && verified.reference !== reference) throw new Error('Provider returned a different reference');
    const result = await this.settleCharge(reference, verified, 'webhook');
    if (result.outcome === 'STILL_PENDING') throw new ConflictException('Payment is not yet confirmed by the provider');
    return result.outcome;
  }

  // ------------------------------------------------------------------
  // Manual giving: unverified until an authorised reviewer verifies it
  // ------------------------------------------------------------------

  async submitManual(user: AuthUser, dto: ManualGivingDto) {
    this.assertManualInput(dto);
    await this.assertPurposeReference(dto.purpose, dto.purposeRefId);
    await this.assertProofOwnership(user.userId, dto.proofAssetId);
    const partner = await this.requireActivePartner(user.userId);
    return this.prisma.$transaction(async (db) => {
      const record = await db.givingRecord.create({
        data: {
          donorUserId: user.userId, submittedById: user.userId, partnerId: partner.id, source: 'MANUAL',
          amount: dto.amount, currency: CURRENCY, givenOn: new Date(dto.givenOn), purpose: dto.purpose,
          purposeRefId: dto.purposeRefId ?? null, method: dto.method, reference: dto.reference?.trim() || null,
          proofAssetId: dto.proofAssetId ?? null, notes: dto.notes?.trim() || null,
          status: 'PENDING_VERIFICATION',
        },
        select: recordSelect,
      });
      await this.audit.recordTx(db, { actorId: user.userId, action: 'giving.manual_submitted', entityType: 'GivingRecord', entityId: record.id, newState: record });
      return record;
    });
  }

  async resubmitManual(user: AuthUser, id: string, dto: ManualGivingDto) {
    await this.requireActivePartner(user.userId);
    this.assertManualInput(dto);
    await this.assertPurposeReference(dto.purpose, dto.purposeRefId);
    await this.assertProofOwnership(user.userId, dto.proofAssetId);
    return this.prisma.$transaction(async (db) => {
      const existing = await db.givingRecord.findFirst({ where: { id, donorUserId: user.userId, source: 'MANUAL' } });
      if (!existing) throw new NotFoundException('Giving record not found');
      const claimed = await db.givingRecord.updateMany({
        where: { id, donorUserId: user.userId, source: 'MANUAL', status: 'CORRECTION_REQUESTED' },
        data: {
          amount: dto.amount, givenOn: new Date(dto.givenOn), purpose: dto.purpose, purposeRefId: dto.purposeRefId ?? null,
          method: dto.method, reference: dto.reference?.trim() || null, proofAssetId: dto.proofAssetId ?? existing.proofAssetId,
          notes: dto.notes?.trim() || null, status: 'PENDING_VERIFICATION', reviewNotes: null,
        },
      });
      if (claimed.count !== 1) throw new ConflictException('Only records needing correction can be resubmitted');
      const updated = await db.givingRecord.findUniqueOrThrow({ where: { id }, select: recordSelect });
      await this.audit.recordTx(db, { actorId: user.userId, action: 'giving.manual_resubmitted', entityType: 'GivingRecord', entityId: id, previousState: existing, newState: updated });
      return updated;
    });
  }

  /** Verify / reject / request correction. The status change, receipt, mandatory audit entry and notification commit together. */
  async review(reviewerId: string, id: string, action: ReviewAction, notes?: string) {
    const nextStatus = { VERIFY: 'VERIFIED', REJECT: 'REJECTED', REQUEST_CORRECTION: 'CORRECTION_REQUESTED' }[action];

    const result = await this.prisma.$transaction(async (db) => {
      const record = await db.givingRecord.findUnique({ where: { id } });
      if (!record) throw new NotFoundException('Giving record not found');
      assertReviewAllowed(record, reviewerId, action, notes);

      const claimed = await db.givingRecord.updateMany({
        where: { id, status: record.status },
        data: {
          status: nextStatus, verifiedById: reviewerId, verifiedAt: action === 'VERIFY' ? new Date() : null,
          reviewNotes: notes?.trim() || null,
        },
      });
      if (claimed.count !== 1) throw new ConflictException('This record was changed by someone else. Please refresh.');
      const receipt = action === 'VERIFY' ? await this.issueReceipt(db, id) : null;

      await this.audit.recordTx(db, {
        actorId: reviewerId, action: `giving.manual_${action.toLowerCase()}`, entityType: 'GivingRecord', entityId: id,
        previousState: { status: record.status }, newState: { status: nextStatus, receipt: receipt?.number }, metadata: { notes },
      });

      let notificationId: string | null = null;
      if (record.donorUserId) {
        const text: Record<ReviewAction, string> = {
          VERIFY: `Your recorded gift of ${record.currency} ${money(record.amount)} was verified. Receipt ${receipt?.number ?? ''}.`,
          REJECT: `Your recorded gift could not be verified. ${notes ?? ''}`,
          REQUEST_CORRECTION: `We need a correction on your recorded gift: ${notes ?? ''}`,
        };
        notificationId = await this.notifications.createInTx(db, {
          userId: record.donorUserId, type: 'GIVING', title: 'Giving record update', body: text[action],
          linkUrl: '/partner/giving', email: true,
        });
      }
      return { receiptNumber: receipt?.number ?? null, notificationId };
    });

    if (result.notificationId) await this.notifications.deliverEmails([result.notificationId]); // after commit only
    return { id, status: nextStatus, receiptNumber: result.receiptNumber };
  }

  /**
   * Finance corrections: a reason is mandatory, nothing is deleted, and the previous and new values are written to
   * the audit log in the same transaction as the change. Concurrent edits are detected with an updatedAt check.
   */
  async correct(actorId: string, id: string, dto: CorrectGivingDto) {
    if (!dto.reason?.trim()) throw new BadRequestException('A reason is required');
    if (dto.purpose) await this.assertPurposeReference(dto.purpose, dto.purposeRefId);

    return this.prisma.$transaction(async (db) => {
      const record = await db.givingRecord.findUnique({ where: { id } });
      if (!record) throw new NotFoundException('Giving record not found');
      const wantsFinancialChange = dto.amount !== undefined || dto.givenOn !== undefined;
      if (wantsFinancialChange && record.source === 'ELECTRONIC') {
        throw new BadRequestException('Amount and date of provider-confirmed gifts cannot be changed');
      }
      if (dto.amount !== undefined) assertGiftAmount(dto.amount);
      if (dto.givenOn) assertGivenOnNotFuture(new Date(dto.givenOn));

      const claimed = await db.givingRecord.updateMany({
        where: { id, updatedAt: record.updatedAt },
        data: {
          ...(dto.purpose ? { purpose: dto.purpose, purposeRefId: dto.purposeRefId ?? null } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes.trim() || null } : {}),
          ...(dto.amount !== undefined ? { amount: dto.amount } : {}),
          ...(dto.givenOn ? { givenOn: new Date(dto.givenOn) } : {}),
        },
      });
      if (claimed.count !== 1) throw new ConflictException('This record was changed by someone else. Please refresh and try again.');
      const updated = await db.givingRecord.findUniqueOrThrow({ where: { id }, select: recordSelect });
      await this.audit.recordTx(db, {
        actorId, action: 'giving.record_corrected', entityType: 'GivingRecord', entityId: id,
        previousState: record, newState: updated, metadata: { reason: dto.reason },
      });
      return updated;
    });
  }

  // ------------------------------------------------------------------
  // Reads
  // ------------------------------------------------------------------

  async myRecords(userId: string, status?: string, year?: string) {
    return this.prisma.givingRecord.findMany({
      where: {
        donorUserId: userId,
        ...(status ? { status } : {}),
        ...(year ? { givenOn: { gte: new Date(Date.UTC(+year, 0, 1)), lt: new Date(Date.UTC(+year + 1, 0, 1)) } } : {}),
      },
      orderBy: { givenOn: 'desc' },
      select: recordSelect,
    });
  }

  async receiptForUser(userId: string, recordId: string) {
    const record = await this.prisma.givingRecord.findFirst({
      where: { id: recordId, donorUserId: userId, status: 'VERIFIED' },
      include: { receipt: true, donor: { select: { firstName: true, lastName: true, email: true } } },
    });
    if (!record?.receipt) throw new NotFoundException('Receipt not found');
    return {
      number: record.receipt.number,
      issuedAt: record.receipt.issuedAt,
      organisation: this.config.get<string>('ORG_NAME') ?? 'Teens Aflame Network Ministry',
      donor: [record.donor?.firstName, record.donor?.lastName].filter(Boolean).join(' ') || record.donor?.email || 'Donor',
      amount: money(record.amount),
      currency: record.currency,
      givenOn: record.givenOn,
      purpose: record.purpose,
      method: record.method,
      reference: record.reference,
    };
  }

  /** Statements and totals only ever include VERIFIED records. */
  async statement(userId: string, year: number) {
    const rows = await this.prisma.givingRecord.findMany({
      where: { donorUserId: userId, status: 'VERIFIED', givenOn: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) } },
      orderBy: { givenOn: 'asc' },
      select: { id: true, amount: true, currency: true, givenOn: true, purpose: true, method: true, receipt: { select: { number: true } } },
    });
    const total = rows.reduce((sum, r) => sum + toKobo(r.amount), 0);
    return {
      year, currency: CURRENCY, total: (total / 100).toFixed(2), count: rows.length,
      items: rows.map((r) => ({ id: r.id, amount: money(r.amount), givenOn: r.givenOn, purpose: r.purpose, method: r.method, receiptNumber: r.receipt?.number ?? null })),
    };
  }

  async adminList(q: { status?: string; source?: string; from?: string; to?: string; search?: string }, skip: number, take: number) {
    const where = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.source ? { source: q.source } : {}),
      ...(q.from || q.to ? { givenOn: { ...(q.from ? { gte: new Date(q.from) } : {}), ...(q.to ? { lte: new Date(q.to) } : {}) } } : {}),
      ...(q.search
        ? { OR: [
            { reference: { contains: q.search, mode: 'insensitive' as const } },
            { donor: { email: { contains: q.search, mode: 'insensitive' as const } } },
          ] }
        : {}),
    };
    const [items, total, pending] = await Promise.all([
      this.prisma.givingRecord.findMany({
        where, skip, take, orderBy: { createdAt: 'desc' },
        select: {
          ...recordSelect,
          donor: { select: { id: true, email: true, firstName: true, lastName: true } },
          partnerId: true,
        },
      }),
      this.prisma.givingRecord.count({ where }),
      this.prisma.givingRecord.count({ where: { status: 'PENDING_VERIFICATION' } }),
    ]);
    return { items, total, pendingVerification: pending };
  }

  async adminGet(id: string) {
    const record = await this.prisma.givingRecord.findUnique({
      where: { id },
      include: {
        donor: { select: { id: true, email: true, firstName: true, lastName: true, phone: true } },
        transaction: { select: { id: true, provider: true, providerReference: true, status: true, channel: true, paidAt: true } },
        receipt: true,
      },
    });
    if (!record) throw new NotFoundException('Giving record not found');
    return record;
  }

  async adminTransactions(skip: number, take: number, status?: string) {
    const where = status ? { status } : {};
    const [items, total] = await Promise.all([
      this.prisma.paymentTransaction.findMany({
        where, skip, take, orderBy: { createdAt: 'desc' },
        select: {
          id: true, provider: true, providerReference: true, amount: true, currency: true, status: true, channel: true,
          paidAt: true, verifiedAt: true, failureReason: true, createdAt: true,
          intent: { select: { purpose: true, donorEmail: true, userId: true } },
          givingRecord: { select: { id: true } },
        },
      }),
      this.prisma.paymentTransaction.count({ where }),
    ]);
    return { items, total };
  }

  // ------------------------------------------------------------------
  // helpers
  // ------------------------------------------------------------------

  private async issueReceipt(db: Db, givingRecordId: string) {
    const year = new Date().getUTCFullYear();
    const counter = await db.counter.upsert({
      where: { key: `receipt:${year}` },
      create: { key: `receipt:${year}`, value: 1 },
      update: { value: { increment: 1 } },
    });
    return db.receipt.create({ data: { givingRecordId, number: formatReceiptNumber(year, counter.value) } });
  }

  /** Recording offline gifts is a partner capability (anyone can still give online). */
  private async requireActivePartner(userId: string) {
    const partner = await this.prisma.partner.findUnique({ where: { userId }, select: { id: true, status: true } });
    if (!partner || partner.status !== 'ACTIVE') {
      throw new ForbiddenException('Recording offline gifts is available to active TANM partners. You can give online at any time.');
    }
    return partner;
  }

  private assertManualInput(dto: ManualGivingDto) {
    assertGiftAmount(dto.amount);
    assertGivenOnNotFuture(new Date(dto.givenOn));
  }

  private async assertPurposeReference(purpose: string, refId?: string) {
    if (['MINISTRY', 'EVENT', 'CAMPAIGN'].includes(purpose)) {
      if (!refId) throw new BadRequestException(`Please choose a ${purpose.toLowerCase()} for this gift`);
      const found =
        purpose === 'MINISTRY' ? await this.prisma.ministry.findFirst({ where: { id: refId, isActive: true }, select: { id: true } })
        : purpose === 'EVENT' ? await this.prisma.event.findFirst({ where: { id: refId }, select: { id: true } })
        : await this.prisma.campaign.findFirst({ where: { id: refId }, select: { id: true } });
      if (!found) throw new BadRequestException('The selected giving target does not exist');
    } else if (refId) {
      throw new BadRequestException('A target can only be set for ministry, event or campaign gifts');
    }
  }

  private async assertProofOwnership(userId: string, assetId?: string) {
    if (!assetId) return;
    const asset = await this.prisma.mediaAsset.findFirst({ where: { id: assetId, uploadedById: userId, visibility: 'PRIVATE' }, select: { id: true } });
    if (!asset) throw new ForbiddenException('Invalid proof of giving attachment');
  }
}
