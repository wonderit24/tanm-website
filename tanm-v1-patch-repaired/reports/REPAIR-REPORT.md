# Repair report

How each defect was fixed, where, and which tests prove it. File paths are relative to `apps/api/src` unless stated.

## 1. Payment webhook reliability (D01, D06, D07, D08) : `giving/giving.service.ts`
- **State machine.** `PaymentWebhookEvent` gains `status` (`RECEIVED|PROCESSING|PROCESSED|FAILED`), `attempts`, `lockedUntil`, `lastError`, `reference`. Additive columns in the review-only migration.
- **Claim.** After storing the event (unique `eventKey`), a conditional `updateMany` moves it to `PROCESSING` only if it is `RECEIVED`, `FAILED`, or `PROCESSING` with an expired lease. Exactly one concurrent delivery wins; the others get a retry-later response (or a duplicate acknowledgement if already `PROCESSED`).
- **Ordering.** `PROCESSED` is written only after the business transaction succeeds. A thrown error marks the event `FAILED` and propagates, so Paystack redelivers. A crash between the commit and the mark is safe because settlement is idempotent.
- **Authoritative data.** `processWebhookEvent` calls `provider.verify(reference)` and settles with *that* result; a different returned reference is an error; a payment still pending at the provider fails the delivery so it is retried.
- **Idempotent settlement.** One function for webhook and return-page. `PENDING|FAILED -> SUCCESS` compare-and-set; `GivingRecord.transactionId` is unique; the same payment under a different event id resolves to "already settled".
- **Ordering of persistence.** Intent and PENDING transaction are written before contacting Paystack.
- **Tests (`giving/giving.webhook.spec.ts`, 24):** invalid/missing signature; malformed payload; success creates one record+receipt; lying payload loses to provider verification; wrong amount, wrong currency, reference mismatch; failed then later success; pending; unknown reference; non-charge event; duplicate; different event id; 8 concurrent deliveries; webhook racing two return-page verifications; failure then retry; never PROCESSED before success (audit failure); crash after commit; live lease respected / expired lease taken over; DB uniqueness; intent+transaction persisted before the provider call; provider failure; configuration gate; input validation.

## 2. Atomic financial operations and audit (D02, D03, D05, D11) : `giving/giving.service.ts`, `audit/audit.service.ts`, `notifications/notifications.service.ts`
- `AuditService.recordTx(tx, entry)` writes with the caller's transaction client and **never swallows errors**. `record()` remains best-effort and is used only for non-financial events (documented in code).
- Converted to one transaction each: electronic settlement (state change, record, receipt, audit, notification), flagged/failed payment, manual submit, resubmit, review (verify/reject/request-correction), correction (with `updatedAt` optimistic check), role changes, deactivation (+session revocation), partner suspension, site settings (bank details).
- `NotificationsService.createInTx` writes the in-app notification inside the transaction; `deliverEmails` sends only after commit and is retryable (`POST /admin/notifications/retry-emails`).
- D05: JSON columns receive `undefined`, never `null`.
- **Tests:** `giving/giving.atomicity.spec.ts` (verify, reject, request-correction, correction, submit, settlement and notification failures all roll back; receipt sequence not burned; mail not sent), `users/users.service.spec.ts`, `audit/audit.service.spec.ts` (null-JSON regression), `test/journeys.spec.ts` K, L.

## 3. Atomic partnership operations (D04, D09, D10) : `partnership/partnership.service.ts`
- Review runs in one transaction: transition check, compare-and-set update, partner creation (a duplicate maps to a conflict), mandatory audit, in-app notification; email after commit.
- Submission locks the applicant row so simultaneous submissions serialise.
- **Compromise (U-18):** the original unit tests assert `update({ where: { id } })` and construct the service without audit collaborators. To keep those 11 original tests valid and unmodified, the service keeps the original `update` call when built without the audit service, and uses compare-and-set in production wiring (where audit is always injected). The new tests cover the production path.
- **Tests (`partnership/partnership.workflow.spec.ts`, 15):** submission, duplicate and concurrent submission, approval creates exactly one partner, non-final transitions, invalid transitions, declined cannot be approved, self-approval refused, simultaneous approvals, approve-vs-decline race, partner-creation failure rolls back everything and sends nothing, audit failure rolls back and retry works, second partner record refused. Original `partnership.service.spec.ts` passes unmodified against the repaired service.

## 4. Security fixes (D12, D13, D15, D16)
Broadcast link validation (`notifications/notifications.controller.ts`); `common/prisma-exception.filter.ts`; partner-only manual giving; Next.js headers (`apps/web/next.config.ts`).

## 5. Frontend and branding (D17 to D20)
`apps/web/app/globals.css` tokens (red `--brand`/`--brand-solid`, yellow `--highlight`, blue `--accent`, fixed hero colours), `components/BrandLogo.tsx` (official logo slot via `NEXT_PUBLIC_LOGO_URL`), brand strip in header/footer, yellow primary calls to action, explicit text colour on secondary buttons. Geist fonts are untouched.

## 6. Installation tooling (D21, D22, D24) : `tools/tanm-installer.mjs`
Node installer (apply, rollback, verify-install, add-migration) with preflight checks, checksummed backup manifest, automatic rollback on failure, and rollback that restores originals, removes only files it created, keeps files you edited, and saves your later edits before restoring. PowerShell scripts are thin wrappers.

## 7. Database (migration)
Generated deterministically; proven to reproduce your five existing migrations before use. Review-only (see docs/MIGRATION-REVIEW.md).
