# Database migration review

Migration: `prisma/migrations/20261101090000_tanm_v1_platform/migration.sql` (installed only by the explicit `add-migration --confirm-reviewed` step; never applied by the installer).

## What it does to existing data: nothing

| Statement type | Count | Notes |
|---|---|---|
| `CREATE TABLE` | 27 | all new tables |
| `CREATE [UNIQUE] INDEX` | 42 | on new tables only |
| `ALTER TABLE ... ADD COLUMN` | 2 | `User.phone`, `User.lastLoginAt` (nullable); `Partner.status` (`NOT NULL DEFAULT 'ACTIVE'`, so existing partners become ACTIVE) |
| `ADD CONSTRAINT ... FOREIGN KEY` | 32 | between new tables, and from new tables to existing ones (`User`, `Partner`) |
| `ADD CONSTRAINT ... CHECK` | 4 | amounts must be > 0 on `GivingIntent`, `PaymentTransaction`, `GivingRecord`, `PartnershipCommitment` |
| `DROP` / `DELETE` / `UPDATE` / `TRUNCATE` / `RENAME` / `ALTER COLUMN` | **0** | |

No existing column or table is changed, dropped or renamed. Your five existing migrations are untouched.

## Schema changes versus your existing schema

Existing models and fields are all preserved with identical types and attributes (checked programmatically). Additive only:
`User` + `phone`, `lastLoginAt` and back-relations; `Partner` + `status` and back-relations.

## Financial design choices in the schema

- Money is `DECIMAL(14,2)` (NGN). CHECK constraints reject zero or negative amounts.
- `GivingRecord.transactionId` is **unique**: one payment transaction can produce at most one giving record, enforced by the database.
- `PaymentTransaction.providerReference` and `GivingIntent.reference` are unique.
- `PaymentWebhookEvent.eventKey` is unique; `status`, `attempts`, `lockedUntil`, `lastError` implement retryable processing.
- Financial links use `ON DELETE RESTRICT` (a transaction with a record, a record with a receipt cannot be deleted). Donor/actor links use `SET NULL`, so deleting a user never deletes financial history.

## How it was verified (and what was NOT)

| Check | Result |
|---|---|
| Generator reproduces your 5 existing migrations exactly (tables, columns, types, defaults, indexes, FKs) | PASS: zero differences |
| Existing migrations + new migration == new `schema.prisma` | PASS (structure comparison) |
| No destructive or data-changing statements | PASS |
| Every foreign key resolves to an existing table/column | PASS |
| All `CREATE TABLE`/`CREATE INDEX` statements accepted by a real SQL engine (SQLite, syntax pass) | PASS |
| Executed on **PostgreSQL** | **NOT TESTED** (no PostgreSQL available where this was built) |
| Prisma's own drift check (`migrate diff`) | **NOT TESTED**: run it yourself (command in the installation guide) |
| CHECK constraints are ignored by Prisma's drift detection | Believed (Prisma does not model CHECKs) but **NOT TESTED**: if `migrate diff` reports them, remove the four `AddCheck` statements or model them separately |

## If something goes wrong

Restore the `pg_dump` taken before applying. The migration is additive, so an alternative is to leave the new tables unused; they do not affect existing features.
