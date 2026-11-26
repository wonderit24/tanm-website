# Go / No-Go recommendation

## Production: **NO-GO**

Do not deploy this to real users, real partners or real money yet. Not because of a known unfixed defect in the code reviewed, but because the evidence required for a production decision does not exist yet:

1. The application has **never been built or started** (NestJS 12, Next 16, Prisma 7, TypeScript 6 compatibility unverified): U-04.
2. The migration has **never run on PostgreSQL**, and Prisma has not confirmed there is no drift: U-03.
3. The Paystack integration has **never been exercised**, even in test mode: U-07.
4. No HTTP-level, end-to-end, browser, accessibility, performance or penetration testing has been done: U-05, U-15, U-16.
5. Open business decisions affect money: refunds and reversals, correcting verified receipts: U-01, U-02.

## Installation into a disposable copy and a development database: **CONDITIONAL GO**

It is reasonable, and the intended next step, to install into a **copy** of the repository on a **branch**, against a **development database that has a fresh `pg_dump`**, so the unverified items above can be verified. Conditions:

- Follow `docs/INSTALLATION-GUIDE.md` exactly: commit first, `--dry-run`, review `git status`, review the migration, run Prisma's drift check on a scratch database **before** applying it, apply only to a development database.
- Use **Paystack test keys only**.
- Send back `tanm-verify-report.txt` and the output of the Prisma drift check so remaining failures can be fixed.

## What has been established (so you know what you are relying on)

- The four reviewer-identified blockers are fixed, plus ten further defects, each with tests that fail when the defect is re-introduced (23/23 API mutants killed).
- The payment path, financial audit, partnership workflow, role changes and bank-detail changes are atomic and idempotent **in the business logic**, proven on a database double (not PostgreSQL).
- The installer and rollback are proven on a disposable copy of your actual repository (65/65 checks, 10/10 mutants).
- 74 routes inventoried: no admin route without authentication; no permission-guarded route without a permission.

## Promotion criteria to reach "GO" for production
All of: `verify-tanm-v1.ps1` fully PASS; Prisma drift check exit 0 and the migration applied to a staging copy of real data; the TESTING.md walkthrough passed including the Paystack failure drill; U-01 and U-02 decided; U-09/U-10 accepted or fixed; backups scheduled and a restore tested; HTTPS and production environment configured.
