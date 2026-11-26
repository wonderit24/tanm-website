# Security review

Scope: the whole API (74 routes), the website, uploads, payments, sessions, installer. Method: line-by-line review of every controller/service, a generated authorization inventory (`ROUTE-AUTHORIZATION-INVENTORY.md`), executed tests on the real guard and service code, rendering tests for XSS, a search for raw SQL and HTML-injection sinks (none found), a secrets scan of the package (none). **No penetration test, dynamic scan, or runtime header check was possible.**

## Findings fixed (see DEFECT-REPORT.md for detail)

| ID | Severity | Finding | Fix | Verified by |
|---|---|---|---|---|
| D01 | Critical | Webhook retry suppression: failed payments never recorded | event state machine + claim | `giving.webhook.spec` (24 tests), mutants M01, M02 |
| D02/D03/D11 | Critical | Financial, role, settings changes not atomic with audit | `recordTx` in one transaction | `giving.atomicity.spec`, `users.service.spec`, M04, M18, M19 |
| D05 | Critical | Audit writes null into JSON columns (runtime failure) | omit empties | `audit.service.spec`, M10 |
| D06 | High | Webhook trusted payload amount/status | authoritative provider verification | webhook spec "lying payload", M05, M06 |
| D07 | High | Failed payment could never settle later (money without record) | FAILED stays settleable | webhook spec, M12 |
| D09/D10 | High/Med | Reviewer race; duplicate application race | compare-and-set; row lock | `partnership.workflow.spec` |
| D12 | Medium | Notification `linkUrl` allowed `javascript:`/off-site | site-relative regex | code review; DTO validator itself NOT executed (stubbed) |
| D13 | Medium | DB errors leaked as 500 | exception filter | NOT TESTED at runtime |
| D15 | Medium | Manual giving open to non-partners | partner-only | `giving.atomicity.spec`, M13 |
| D16 | Medium | No website security headers | `next.config.ts` headers | NOT TESTED at runtime |

## Controls verified (executed unless stated)

| Area | Result |
|---|---|
| **Authentication** | Passwords hashed (argon2 in production; scrypt stand-in in tests); no hash in any response; identical failure for unknown email and wrong password; deactivated users refused. PASS (logic) |
| **Refresh tokens** | Stored only as SHA-256; rotation; reuse outside a 10 s grace window revokes every session and is audited; inside the window it does not. PASS (logic) |
| **Password reset** | Enumeration-safe response; token hashed, 1 hour, single use; reset and change revoke all sessions; inactive users get none. PASS (logic). Email delivery NOT TESTED |
| **Authorization** | 23 admin handlers each declare exactly the expected permission; real guard: anonymous, no role, wrong role are refused and the right role admitted; several-permission routes require **all**; undeclared permission is denied; revocation takes effect on the next request. PASS. **Generated inventory: 0 `/admin` routes without authentication, 0 permission-guarded routes without a permission.** HTTP status codes NOT TESTED |
| **Horizontal privilege escalation** | A second partner cannot read another's giving, receipts, statements, commitments, or resubmit another's record; non-partners cannot open the portal. PASS (logic) |
| **Separation of duties** | Nobody reviews their own partnership application or gift; only a Super Admin changes Super Admin; nobody removes their own Super Admin or deactivates themselves. PASS |
| **Finance** | Reason mandatory; electronic amounts immutable; no delete endpoint; unverified gifts excluded from totals/statements/receipts; atomic audit. PASS (logic) |
| **Webhook** | HMAC-SHA512 over the raw body with constant-time compare (tampered body, wrong secret, missing, wrong length all refused); invalid signature stores nothing. PASS. Raw-body capture in Nest (`rawBody: true`) NOT TESTED |
| **Input validation** | Content engine whitelists fields (clients cannot set status, ids, timestamps), enums, URLs (`javascript:`/`data:` refused), lengths, dates. PASS. **DTO validation via class-validator was NOT executed** (stubbed) |
| **File uploads** | Allow-list, size caps, magic-byte check (declared type vs content), random names, path-traversal refused. PASS (units). Multer/HTTP NOT TESTED |
| **Rate limiting** | Limiter unit-tested (limit, per-client, disable flag). Applied to login, register, refresh, forgot/reset, giving intents, contact, uploads. Per-process memory only |
| **XSS** | 497 render checks include hostile strings in titles, bodies, authors: always escaped; no `dangerouslySetInnerHTML`; no `javascript:` links. Negative control proves the check can fail. PASS (server render) |
| **SQL injection** | No raw SQL anywhere (all Prisma, parameterised). Search of the code base: none |
| **CSRF** | Access token travels in a header (not a cookie). The only cookie is the refresh token (`HttpOnly`, `SameSite=Lax`, `Secure` in production) plus an Origin check on refresh/logout. Code review; NOT TESTED in a browser |
| **CORS / headers** | API: helmet and a single allowed origin. Web: nosniff, frame deny, referrer policy, permissions policy, HSTS. NOT TESTED at runtime. **No CSP** (U-09) |
| **Secrets / logs** | No secrets in the package; `.env*` ignored; audit log strips keys containing password/hash/token/secret; email bodies never logged; reset links logged only with `DEV_LOG_RESET_LINKS=true` |
| **Sensitive data exposure** | Responses select explicit fields; `GET /giving/verify/:reference` (public) exposes status/amount/receipt number only for an unguessable reference |

## Residual risks (also in UNRESOLVED-ISSUES.md)
CSP missing (U-09); in-memory rate limiter, no per-account lockout, no MFA, no email verification (U-10); account existence revealed at registration (U-11); webhook payloads stored with customer data need a retention policy (U-20); `GET /assets/:id` serves any PUBLIC asset by id, including files attached to unpublished content; no malware scanning; all runtime and framework behaviour unverified (U-04, U-05).
