# Defect report

Source: **R** = raised by the reviewer in `input/REVIEW-BLOCKERS.md`; **F** = found during this engineering review. Every fix is covered by at least one test that fails when the defect is re-introduced (mutation-tested; see TEST-REPORT.md).

| ID | Severity | Src | Defect | Consequence | Status |
|---|---|---|---|---|---|
| D00 | High | prior | `apps/web/app/layout.tsx` contained a non-UTF-8 character (a Windows-1252 em dash) | Web production build failed | FIXED (layout is pure ASCII; every shipped file is checked for non-ASCII) |
| D01 | **Critical** | R | A duplicate webhook delivery returned success as soon as its event key already existed, without checking the original had been processed. The event was stored before processing and never given a state | If the first attempt failed, every provider retry was acknowledged and **the payment was never recorded** | FIXED: event state machine, atomic claim, lease, FAILED-then-retry |
| D02 | **Critical** | R | Finance review (verify/reject/request correction) wrote its mandatory audit entry in a separate step after the status change | A failed audit write left a verified gift with no audit trail (or an error after the change committed) | FIXED: change, receipt, audit and notification in one transaction |
| D03 | **Critical** | R | Finance corrections updated the record, then audited separately | Same as D02; previous values could be lost | FIXED: one transaction, optimistic concurrency check, reason mandatory |
| D04 | High | R | Partnership review committed the status change and partner creation, then wrote audit and sent notification outside the transaction | Approval without audit trail; notification could describe a change that rolled back | FIXED: audit and in-app notification inside the transaction; email only after commit |
| D05 | **Critical** | F | `AuditService` passed a plain `null` to JSON columns when a state field was empty. Prisma rejects this at runtime | Every audit entry without before/after state would throw: either silent loss of audit (best-effort callers) or failure of the whole operation (strict callers) | FIXED: empty values are omitted; regression test runs against a database double that enforces the Prisma rule |
| D06 | High | F | The webhook acted on the amount/status in the webhook body | A forged-but-signed or replayed body could settle with attacker-chosen figures; no authoritative check | FIXED: Paystack's verify endpoint is the source of truth; amount, currency and reference are checked |
| D07 | High | F | A payment marked FAILED could never settle | A customer who retried and paid on the same checkout was charged but **no giving record was created** | FIXED: FAILED remains settleable; test "late success after failure" |
| D08 | Medium | F | The payment transaction row was created only after Paystack initialisation returned | A crash in between produced a payment for an unknown reference (orphan) | FIXED: intent and PENDING transaction are persisted first |
| D09 | High | F | Two reviewers could act on one application simultaneously (approve vs decline) | A partner could exist behind a DECLINED application | FIXED: compare-and-set on the previous status; tests for approve/approve and approve/decline races |
| D10 | Medium | F | Two simultaneous submissions could create two active applications | Duplicate applications | FIXED: row-level lock on the applicant inside the transaction |
| D11 | High | F | Role changes, user deactivation, partner suspension and bank-detail setting changes were audited best-effort or after the fact | Permission and bank-detail changes without a guaranteed audit entry | FIXED: atomic with `recordTx`; settings invalid input now returns 400, not 404 |
| D12 | Medium | F | Broadcast notification `linkUrl` accepted any string | `javascript:`/off-site links injected into every user's notifications | FIXED: site-relative paths only |
| D13 | Medium | F | Database errors (duplicate key, missing row) surfaced as HTTP 500 | Poor errors, internal noise | FIXED: global filter maps to 409/404 |
| D14 | Medium | F | Public lists and search exposed titles/summaries of members-only resources; no Staff access level | Violates "public search never exposes private content" | FIXED (in the reviewed patch lineage; re-verified here) |
| D15 | Medium | F | Manual giving was open to any registered user | Contradicts the Blueprint roles (partner capability) | FIXED: active partners only |
| D16 | Medium | F | Website sent no security headers | Clickjacking, MIME sniffing | FIXED: nosniff, frame deny, referrer, permissions, HSTS. **CSP still missing** (U-09) |
| D17 | High | F | Dark-mode buttons: white text on the light red used for text (3.12:1) | Fails WCAG AA | FIXED: separate solid red (5.88:1) |
| D18 | Medium | F | Home hero gradient used a blue that turns pale in dark mode under white text | Unreadable hero in dark mode | FIXED: fixed hero colours |
| D19 | High | F | Hero "secondary" button inherited white text on a white card background | Button text invisible on the home page | FIXED; render test added |
| D20 | Medium | F | Theme used placeholder orange instead of TANM red/yellow/blue | Off-brand | FIXED (approximate hex values; official logo BLOCKED, U-08) |
| D21 | High | R/F | Installer scripts were PowerShell, never executed by the author; wildcard bracket paths (`[slug]`) could silently skip files; rollback could delete files you had edited | Unsafe, unverifiable installation | REPLACED by a Node installer with 17 executed scenarios (65 checks) |
| D22 | Low | F | After a rollback, the leftover backup folder made git look "dirty" and blocked a re-install | Annoying false refusal | FIXED (found by the installer tests) |
| D23 | Low | F | Two of my own tests passed for the wrong reason (amount 1 fails the minimum gift anyway; guard "all vs any" untested) | Weak safety net | FIXED (found by mutation testing) |
| D24 | Medium | F | No automatic schema-compatibility or baseline check before installing | Could overwrite local work or drop custom schema | FIXED in installer (preflight) |

## Defects deliberately NOT fixed
See UNRESOLVED-ISSUES.md. Notable: no refund/chargeback handling (U-01), no CSP (U-09), in-memory rate limiter (U-10).
