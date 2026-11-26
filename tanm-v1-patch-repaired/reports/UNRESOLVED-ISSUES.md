# Unresolved issues register

Severity: H high, M medium, L low. "Owner" = needs a decision or action from you.

| ID | Sev | Issue | Why unresolved | What is needed |
|---|---|---|---|---|
| U-01 | H | **No refund, chargeback or reversal handling.** Paystack `refund.*` / `charge.dispute.*` events are acknowledged and ignored; recognised giving cannot be reversed in the system | The Blueprint does not define reversal rules; inventing them would risk financial records | Owner: define policy (who authorises, receipt void/reissue, reporting treatment) |
| U-02 | M | Correcting the amount of an already-verified manual gift silently changes what its receipt shows | Policy undefined (void and reissue vs allow) | Owner decision |
| U-03 | H | Migration and all concurrency behaviour **not run on PostgreSQL**; Prisma `migrate diff` not run | No PostgreSQL available (BLOCKED) | Run the commands in `docs/INSTALLATION-GUIDE.md` step 5 |
| U-04 | H | Build, lint and runtime compatibility with **NestJS 12, Next 16, Prisma 7, TypeScript 6** unverified | No packages installable (BLOCKED) | Run `verify-tanm-v1.ps1`; expect a fix cycle |
| U-05 | H | No HTTP-level, end-to-end or browser testing; DTO validation pipeline not executed; real Nest startup untested | BLOCKED | Run `pnpm --filter api test:e2e`, add Playwright journeys |
| U-06 | M | PowerShell wrappers and Windows path handling of the installer **not tested** (Node installer tested on Linux paths) | No PowerShell/Windows available | Run `apply ... --dry-run` first |
| U-07 | H | Paystack integration never run against Paystack; the verify-response fields used (`status`, `amount`, `currency`, `reference`, `channel`, `paid_at`) follow Paystack's documented shape but are unverified | BLOCKED | Test-mode run (docs/EXTERNAL-CONFIGURATION.md) |
| U-08 | M | Official logo not used; brand hex values are approximations of red/yellow/blue | Logo link not retrievable | Owner: supply the logo file and exact colours |
| U-09 | M | No Content-Security-Policy on the website | Needs per-request nonces in Next.js | Add report-only CSP, then enforce |
| U-10 | M | Rate limiter is per-process memory; no account lockout, MFA or email verification | Scope / infrastructure | Redis limiter; product decision on MFA/verification |
| U-11 | L | Registration reveals that an email already has an account | Common trade-off | Owner decision |
| U-12 | M | Local-disk uploads only (no S3); backup script exists but is not scheduled; no off-server copies | Infrastructure | Provide storage and schedule backups |
| U-13 | M | Blueprint notifications "event reminder" (automatic), "new resource", and email broadcast not built. Event reminders are manual | Needs a scheduler / sending service decision | Owner decision |
| U-14 | M | Finance reconciliation against Paystack statements not built (transaction list and flagged items only) | Scope | Define reconciliation process |
| U-15 | M | Accessibility audit, keyboard and screen-reader testing, real-device responsive testing not done | BLOCKED (no browser) | Run axe/Lighthouse and manual checks |
| U-16 | M | No performance or load testing | BLOCKED | Load test after first deployment |
| U-17 | M | Concurrency tests serialise transactions (database double); the compare-and-set design assumes PostgreSQL READ COMMITTED | Cannot run PostgreSQL | Repeat the webhook/approval races on PostgreSQL |
| U-18 | L | Partnership review keeps two code paths (original `update` when built without audit, compare-and-set in production) only to preserve your 11 original tests unmodified | Preserving existing tests was a requirement | Update the original spec's `where` assertion and delete the legacy path |
| U-19 | L | Blueprint ambiguities handled by judgement: manual giving limited to partners (per Roles); `/partner/giving` lets any signed-in user see their own giving; "Project" giving purpose has no project entity | Blueprint silent | Confirm each |
| U-20 | M | `PaymentWebhookEvent.payload` stores provider customer data indefinitely | No retention policy defined | Define retention and purge |
| U-21 | L | Starter assets (`public/*.svg`) remain unused in `apps/web/public` | Not deleted: the installer never deletes your files | Delete manually |
| U-22 | L | Unverified Blueprint exclusions check: no excluded V1 features were intentionally added | Review by reading, not an automated check | Spot-check against the Blueprint |
