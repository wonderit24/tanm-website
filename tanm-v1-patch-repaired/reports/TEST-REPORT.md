# Test report

**Read this first.** The environment this work was done in had **no network, no PostgreSQL, and none of NestJS, Next.js, Prisma, Vitest or Playwright installed**. A real install, build, database run, HTTP test or browser test was therefore **impossible** and is reported BLOCKED, not passed. What *was* executed is described precisely below, with its limits. Raw logs are in `evidence/`.

Status legend: **PASS** verified successfully (in the stated form) | **FAIL** tested and failed | **NOT TESTED** not executed | **BLOCKED** cannot be executed here | **PARTIAL** some but not all criteria verified.

## What was actually executed, and what it is worth

| Harness | What it is | Proves | Does NOT prove |
|---|---|---|---|
| API specs under real TypeScript execution (`tsx`) with a Vitest-compatible runner | Your real service/guard/rule code, run unmodified. Only the *frameworks* are stand-ins (NestJS exception classes and inert decorators, `class-validator` no-op decorators, `argon2` via Node scrypt) | Business logic, authorization decisions (real `PermissionsGuard`), workflows, financial rules | NestJS wiring, HTTP, DTO validation pipeline (class-validator was stubbed), real Prisma types |
| In-memory database double (`apps/api/test/support/fake-prisma.ts`) | Unique constraints, atomic compare-and-set, transaction rollback, serialised transactions, Prisma's no-null-JSON rule | Atomicity, idempotency, rollback-on-audit-failure, concurrency logic | PostgreSQL isolation levels, foreign keys, indexes, performance |
| React server-rendering with a fixture API | Real page and component code rendered to HTML (React 19.2.5); `next/link` and `next/navigation` stand-ins | Content appears, hostile input is escaped, empty/error states, labels, alt text | Next.js build, client-side interactivity, layout, responsive behaviour |
| Node installer tests | The real installer on disposable copies of **your actual repository** (extracted from `tanm-share.rar`) with full before/after file hashing | Install, dry-run, refusal cases, rollback fidelity, failure recovery | Windows paths/PowerShell wrappers |
| Static analysis | TypeScript syntax, schema relations, migration structure, DI graph, route inventory | Structural correctness | Runtime behaviour |

**Calibration.** The runner was validated before use: a deliberately wrong canary test fails as it should; and **your original specs on your original code give 11 passed** (your Batch 2 report said 12 across 4 files; the 12th is `app.controller.spec.ts`, which needs Nest's own testing module and cannot run here: 11 + 1 = 12).

**Mutation testing.** Every suite was attacked by re-introducing defects into scratch copies: API 23/23 killed, installer 10/10 killed, render harness negative control (insecure text renderer) detected, DI checker negative control detected. Two weak tests were found this way and fixed (D23).

## Results

| # | Check (your required list, section 10) | Status | Evidence / limit |
|---|---|---|---|
| 1 | Dependency installation | **BLOCKED** | no network. Command: `pnpm install` |
| 2 | Prisma validation | **BLOCKED** | static substitute PASS: all 34 models, every relation has its back-side; existing models unchanged. Command: `pnpm exec prisma validate` |
| 3 | Prisma client generation | **BLOCKED** | `pnpm exec prisma generate` |
| 4 | API TypeScript build | **BLOCKED** | substitute: syntax check of all API source + test files PASS; strict type-check with stubbed packages shows only stub artifacts. Real types need `pnpm --filter api build` |
| 5 | Web TypeScript checks | **BLOCKED** | substitute: syntax PASS. `pnpm --filter web build` |
| 6 | API build / Web production build | **BLOCKED** | as above |
| 7 | Unit tests | **PARTIAL** | **199 passed, 0 failed** across 22 spec files (11 original, 188 new). Under the stand-in runner, not real Vitest. `evidence/api-tests.txt` |
| 8 | Integration tests | **PARTIAL** | service-level against the in-memory database double (journeys, atomicity, webhook). **No real database.** |
| 9 | End-to-end tests | **BLOCKED** | no Nest/Postgres/browser. Existing `test:e2e` needs a database |
| 10 | Database migration validation | **PARTIAL** | structure PASS (calibrated generator; existing + new == schema; 0 destructive statements; 86 CREATE statements accepted by SQLite). **Not run on PostgreSQL; Prisma `migrate diff` not run.** |
| 11 | Security checks | **PARTIAL** | route inventory (74 routes), authorization matrix PASS, XSS render checks PASS, secrets scan PASS. No penetration test, no runtime header check |
| 12 | Installer verification | **PASS** (Node, Linux paths) / **NOT TESTED** (Windows, PowerShell wrappers) | 17 scenarios, **65/65**, mutation 10/10 |
| 13 | Rollback verification | **PASS** (same limits) | byte-for-byte tree comparison after rollback; failure injection; post-install edits preserved |
| 14 | Web page rendering | **PARTIAL** | **497/497** render checks over 41 routes. Not a browser |
| 15 | Dependency-injection wiring | **PARTIAL** | static: 16 modules, 73 constructor dependencies, none missing, no unreachable controllers. Real Nest startup NOT TESTED |

## Required user journeys (your section 10, A to O)

Executed in `apps/api/test/journeys.spec.ts` (28 tests) and the suites named, at **service level on the database double**. No journey was run over HTTP, against PostgreSQL, against Paystack, or in a browser, so **every journey is PARTIAL at best**.

| | Journey | Logic result | What remains unverified |
|---|---|---|---|
| A | New user registers and logs in | PASS (normalised email, no hash exposed, duplicate refused, indistinguishable failures, deactivated blocked, refresh rotation, password reset) | HTTP layer, DTO validation, cookies, UI |
| B | User submits partnership application | PASS | HTTP/UI |
| C | Authorised officer reviews | PASS (real `PermissionsGuard` admits officer, refuses applicant) | HTTP |
| D | Approval gives exactly one partner record | PASS (incl. duplicate, concurrent, approve-vs-decline) | real DB uniqueness |
| E | Partner sees only their own information | PASS (second user sees none of the giving, receipts, statements, commitments; non-partner refused) | HTTP/UI |
| F | User initiates online giving | PASS (intent + PENDING transaction persisted before the provider call) | real Paystack: BLOCKED |
| G | Successful Paystack payment creates exactly one verified record | PASS (provider-verification result is authoritative) | real Paystack: BLOCKED |
| H | Duplicate webhook does not duplicate | PASS (same event, different event id, 8 concurrent, webhook vs return-page) | PostgreSQL concurrency |
| I | Failed webhook can be retried | PASS (failure, crash-after-commit, expired lease) | real redelivery by Paystack |
| J | Manual giving unverified until authorised verification | PASS (excluded from statements until verified; self-verification refused) | UI |
| K | Correction needs a reason and a mandatory audit record | PASS | UI |
| L | Audit failure rolls back the financial change | PASS (every financial operation) | PostgreSQL transaction semantics |
| M | Unauthorised users cannot reach admin functions | PASS (23 admin handlers, anonymous / no role / wrong role / right role) | HTTP 401/403 responses |
| N | Event registration | PASS (capacity, duplicate, cancellation, closed, deadline) | UI, true concurrent capacity on PostgreSQL |
| O | CMS content appears on the public website | PARTIAL (publication workflow and visibility PASS at service level; pages render correctly from fixtures) | the real API serving the real pages |

## Original tests
Your original `jwt.strategy`, `permissions.guard` and `partnership.service` specs (11 tests) pass **unmodified** against the repaired code (`evidence/api-tests.txt`).

## Commands to reproduce on your machine
```powershell
pnpm install ; pnpm exec prisma validate ; pnpm exec prisma generate
pnpm --filter api build ; pnpm --filter api test ; pnpm --filter api lint
pnpm --filter web lint ; pnpm --filter web build
powershell -ExecutionPolicy Bypass -File <patch>\verify-tanm-v1.ps1
```
Expect first-run fixes: NestJS 12, Next 16, Prisma 7 and TypeScript 6 are newer than the builder could verify.
