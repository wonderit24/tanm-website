# Testing

## Automated (run on your machine with the real tools)

```powershell
pnpm --filter api test           # all unit, service and journey specs (Vitest)
pnpm --filter api test:e2e       # existing e2e test; needs a reachable database and JWT_SECRET
pnpm --filter api lint
pnpm --filter web lint
```

| Spec area | Files |
|---|---|
| Payment webhook reliability (duplicate, concurrent, failure/retry, signature, amount, currency, lease takeover, crash recovery) | `giving/giving.webhook.spec.ts`, `payments/paystack.provider.spec.ts`, `giving/giving.rules.spec.ts` |
| Atomic finance + audit (rollback on audit failure), manual giving, corrections | `giving/giving.atomicity.spec.ts` |
| Partnership workflow, concurrency, rollback, notifications after commit | `partnership/partnership.workflow.spec.ts` (+ your original `partnership.service.spec.ts`, unchanged) |
| User journeys A to O and route-authorization inventory | `test/journeys.spec.ts` |
| Roles, permissions, seed sync, user administration | `auth/rbac-sync.spec.ts`, `users/users.service.spec.ts`, `partners/partners.service.spec.ts` |
| Sessions, password reset | `auth/auth.service.spec.ts`, `auth/auth.password-reset.spec.ts` |
| Content engine, workflow, consent, resource access | `cms/*.spec.ts`, `common/workflow.spec.ts` |
| Events, notifications, uploads, limiter, audit | `events/`, `notifications/`, `storage/`, `common/rate-limit.guard.spec.ts`, `audit/audit.service.spec.ts` |

The service and journey specs run against `apps/api/test/support/fake-prisma.ts`, an **in-memory database double** (unique constraints, transaction rollback, serialised transactions). It proves the business logic, **not PostgreSQL behaviour**. Real-database and HTTP-level tests still need to be run by you.

## Manual end-to-end walkthrough (use Paystack TEST keys only)

1. **Visitor:** home, events, an event page, media, a resource; register; register for an event.
2. **Partner:** apply at `/partnership`; approve as a Partnership Officer; give online with a Paystack test card; confirm the return page shows a receipt; in the Paystack dashboard re-send the webhook and confirm no second gift appears.
3. **Failure drill:** stop the API, make a test payment, start the API, re-send the webhook from Paystack: the gift must appear exactly once.
4. **Finance:** record a manual gift as the partner; verify it as a *different* finance user (verifying your own must fail); correct a record (a reason is required); export the report; open `/admin/audit` and confirm each step is logged.
5. **Content:** create a media item with speaker, series, event, scripture, thumbnail and audio; submit, approve, publish; confirm it appears in `/media`, on the event and series pages, and in search. A media item flagged under-18 must refuse to publish until consent is ticked.
6. **Events:** create, publish, open registration, register, export CSV, send a reminder, mark attended.
7. **Security spot checks:** a non-admin visiting `/admin` is refused; an admin API without a token returns 401; a members-only resource is absent from public lists and search.
