# Architecture

Modular monolith, one repository, one database.

```
apps/web  (Next.js)  --/backend/* proxy-->  apps/api (NestJS, /api/v1)  -->  PostgreSQL (Prisma)
                                                                        -->  local file storage
                                                                        -->  Paystack (HTTPS + signed webhook)
```

## API modules (`apps/api/src`)

| Module | Responsibility |
|---|---|
| `auth` | Register, login, refresh-token rotation, logout, password reset/change, `me`, permissions lookup |
| `users` | Profile, admin user list, role assignment, activate/deactivate |
| `partnership`, `partners` | Applications and review; partner portal (dashboard, commitments); partner administration |
| `giving`, `payments` | Giving intents, payment transactions, giving records, receipts, statements, manual-giving review, corrections; Paystack adapter and webhook |
| `cms` | One schema-driven content engine for ministries, series, campaigns, events, media, resources, testimonies, pages, announcements, FAQs, leadership, home sections; site settings; contact form |
| `events` | Registration (capacity, deadline), attendance, CSV export, reminders |
| `media` | File uploads (validated) and controlled file delivery |
| `search`, `reports`, `notifications`, `audit` | Global search, dashboards and reports, in-app and email notifications, audit log |
| `common`, `mail`, `storage` | Guards, rate limiter, pagination, workflow rules, mail and storage services |

## Key design decisions

- **Permissions are server-side.** Roles map to permission keys (`common/constants.ts`, mirrored in `prisma/seed.mjs`; a test enforces they match).
- **Sessions.** 15-minute JWT access token held in memory by the browser; 30-day rotating refresh token in an httpOnly cookie, stored hashed. Re-use of an old refresh token revokes all sessions (with a 10 s grace for two tabs).
- **Audit.** Mandatory audit entries are written with the same transaction client as the change (`AuditService.recordTx`); best-effort `record` is used only for non-financial events.
- **Content engine.** `cms/content.config.ts` declares each content type's fields, permissions and visibility. Only declared fields can be written, so clients cannot set `status`, ids or timestamps.
- **Content workflow.** Draft, In Review, Approved, Published, Archived. Approving/publishing needs the publish permission; sensitive content needs confirmed consent.
- **Money.** `Decimal(14,2)` NGN. See `docs/FINANCE.md`.
- **Audit.** Actor, action, entity, previous/new state, metadata, IP. Secrets are stripped. Financial and role changes are audited in strict mode.

## Deviations from the Blueprint (and why)

- No `packages/*` shared libraries were created. All UI lives in `apps/web/components` and validation types live next to the API; with one frontend and one API there is nothing to share yet. Add packages when a second consumer exists.
- Search uses PostgreSQL case-insensitive matching, not a search engine.
