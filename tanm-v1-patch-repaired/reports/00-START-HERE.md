# TANM V1 repaired patch: start here

**Recommendation: NO-GO for production. CONDITIONAL GO to install into a disposable copy with a development database** (see `GO-NO-GO.md`).

## What this archive is
A repaired and re-verified version of the TANM V1 patch. It is for **independent review and approval first**; nothing has been installed into your project.

## Headline results (all from executed runs; raw logs in `evidence/`)

| Area | Result |
|---|---|
| Reviewer's 4 blockers (webhook retry, finance audit atomicity, corrections, partnership audit) | **Fixed**, each with tests that fail if the defect returns |
| Additional defects found and fixed | **20** (D05 to D24), including 4 more critical/high payment and audit defects |
| API tests | **199 passed, 0 failed** (22 files; 188 new + your 11 original, unmodified) |
| API mutation testing | **23 / 23** re-introduced defects detected |
| Page render checks (41 routes, XSS, a11y hygiene, API-down) | **497 / 497** |
| Installer and rollback (disposable copy of YOUR repository) | **65 / 65**; mutation **10 / 10** |
| Static checks (syntax, schema, migration, DI graph, routes, secrets, non-ASCII) | all PASS |
| Route authorization inventory | 74 routes; 0 admin routes without authentication |

## What could NOT be done (BLOCKED, not passed)
No network, PostgreSQL, NestJS, Next.js, Prisma, Vitest or browser was available. So: **no real install/build, no database run (the migration has never run on PostgreSQL), no Paystack call, no HTTP/e2e/browser test.** The API tests ran on your real code with *framework stand-ins* and an *in-memory database double*. See `TEST-REPORT.md` for exactly what that does and does not prove. The official logo could not be retrieved (BLOCKED).

## Read in this order
1. `GO-NO-GO.md` 2. `TEST-REPORT.md` 3. `DEFECT-REPORT.md` and `REPAIR-REPORT.md` 4. `SECURITY-REVIEW.md` 5. `UNRESOLVED-ISSUES.md` 6. `FEATURE-COMPLETION-MATRIX.md` 7. `MIGRATION-REVIEW.md` 8. `INSTALLATION-GUIDE.md`, `BACKUP-AND-ROLLBACK-GUIDE.md`, `EXTERNAL-CONFIGURATION.md` 9. `FILES-CHANGED.md`, `ROUTE-AUTHORIZATION-INVENTORY.md`

## Layout
`files/` (changes to your repo) | `migration/` (review-only SQL) | `tools/tanm-installer.mjs` (apply, rollback, verify-install, add-migration) | `apply/rollback/verify-tanm-v1.ps1` (thin wrappers) | `patch-manifest.json` | `reports/` | `verification-harness/` (scripts used to produce the evidence; hard-coded sandbox paths, provided for transparency).
