# TANM V1 patch review — pre-installation findings

## Status
This archive is a source patch, not a verified installation. The review did not execute PowerShell, install dependencies, connect to PostgreSQL, run Prisma, or execute the 113 new tests. Do not apply the database schema until the blockers below are resolved and the patch is tested against a clean copy of the actual repository.

## Installer/rollback repairs in this reviewed archive
- The installer now records every copied helper script and the package merge utility in `MANIFEST.csv`.
- Existing versions of those helper files are backed up before replacement.
- The complete manifest is persisted before file modifications begin.
- If the package merge command fails, the installer reports the backup location and stops.
- Rollback no longer recursively deletes empty directories throughout the repository.
- Rollback validates manifest paths and refuses unknown manifest statuses.
- Root `package.json`, `.gitignore`, patch files, and helper scripts are included in rollback tracking.

These are static script edits only. They have not been executed in Windows PowerShell and remain unverified at runtime.

## Application-level blockers found by source inspection

### 1. Paystack webhook retry can be permanently suppressed — BLOCKER
`apps/api/src/giving/giving.service.ts`, `handleWebhook()` creates a `PaymentWebhookEvent` row before settlement. If settlement fails after that insert, Paystack retries the same event. The duplicate-key handler currently returns `{ received: true, duplicate: true }` without checking whether the existing event was processed. The original row can remain unprocessed forever, so a legitimate successful payment may never create its giving record. Retry handling must resume unprocessed events while remaining concurrency-safe.

### 2. Audit records are not atomic with several business mutations — BLOCKER for financial controls
Manual giving review and correction update financial records in a database transaction, then write the strict audit record in a separate operation. If audit persistence fails, the API can return an error after the financial change has already committed. Similar post-commit auditing occurs in payment settlement and partnership review. The financial mutation and its mandatory audit entry should be in the same database transaction, or the operation should use a durable outbox with a clearly defined failure policy.

### 3. Finance correction is update-then-audit — BLOCKER
`GivingService.correct()` updates the giving record before writing the strict audit record. A failed audit write does not roll back the correction. This contradicts the documentation's claim that previous and new financial values are audited as part of the operation.

### 4. Partnership audit is best-effort — HIGH
`PartnershipService` calls `audit?.record()` after the application transaction. `AuditService.record()` defaults to non-strict and swallows persistence failures. The report/docs should not describe all financial/administrative actions as guaranteed audited until this is addressed.

## Integration checks still required against the actual repository
- Compare the replacement Prisma schema to the current schema and confirm every existing field, relation, enum/string value, index and constraint is preserved.
- Inspect the generated migration SQL; do not apply until it is confirmed additive and contains no destructive statements.
- Confirm dependency versions and workspace package manifests. The patch's setup instructions add `helmet` and optionally `nodemailer`, but the patch does not provide a lockfile update.
- Confirm the existing `PrismaService` adapter/configuration is compatible with the replacement app module and new shared Prisma module.
- Confirm all existing auth and partnership tests still pass alongside the new tests.
- Confirm raw request-body capture for Paystack webhook signature verification with the actual installed Nest/Express versions.
- Review the actual permission seed and bootstrap-admin flow before granting any production role.
- Test ownership/isolation for every account, partner, finance and admin endpoint.
- Review upload storage access controls, file serving, allowed file types, size limits and production storage configuration.
- Perform a clean install/build/test and manual browser walkthrough before calling any feature complete.

## What is not claimed
No new application code has been runtime-tested. No database migration has been generated or applied. No payment provider, SMTP server, cloud storage, production secrets, or production deployment has been configured.
