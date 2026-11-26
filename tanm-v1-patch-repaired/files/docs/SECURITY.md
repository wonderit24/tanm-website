# Security notes

See `reports/SECURITY-REVIEW.md` (in the patch archive) for the full audit and `reports/ROUTE-AUTHORIZATION-INVENTORY.md` for every route.

| Rule | Implementation |
|---|---|
| Never trust the frontend | DTO validation (whitelist, forbid unknown), content-field whitelists, server-side permission checks on every admin route (74 routes inventoried; 0 admin routes without authentication) |
| Own data only | Giving history, receipts, statements, notifications, registrations are queried by the authenticated user id (tested against a second user) |
| Passwords | argon2; 8 to 128 characters; equalised timing for unknown emails |
| Sessions | 15-minute access token held in memory; 30-day rotating refresh token in an httpOnly cookie stored hashed; reuse detection (10 s grace for two tabs); reset/change revokes all sessions |
| Financial and permission changes audited | Written **in the same transaction** as the change; if the audit write fails, the change rolls back (finance, partnership, roles, deactivation, partner suspension, bank-detail settings) |
| Payment safety | Signature on raw body; authoritative provider verification; amount+currency check; idempotent, retryable processing; unique DB constraints |
| Uploads | Allow-list, size caps, magic-byte check, random names, private files only via access checks, `nosniff` |
| Headers | API: helmet. Web: nosniff, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy, HSTS |
| Rate limiting | In-memory per API instance (see limitations) |
| Secrets | `.env*` ignored; none in the repository; seed admin from environment only |
| Youth data | `involvesMinors` + `consentConfirmed` gate publication; testimonies always need consent; no public member directories |

## Limitations
- No Content-Security-Policy on the website (needs per-request nonces with Next.js). Recommended next step: report-only CSP first.
- Rate limiter is per process; use Redis before running several API instances. No per-account lockout, no MFA, no email verification at sign-up.
- Registering with an existing email reveals that the account exists (rate-limited); forgot-password does not.
- No malware scanning of uploads. No penetration test has been performed.
