# Route authorization inventory (generated from the source by `route-inventory.py`)

74 HTTP routes. Columns: method, path, authentication, required permission (checked by `PermissionsGuard` on the server), rate limit, notes.

| Method | Path | Authentication | Permission | Rate limit | Notes |
|---|---|---|---|---|---|
| GET | `/` | NONE (public) | - | global 300/60s |  |
| GET | `/admin/audit` | JWT required | AUDIT_VIEW | global 300/60s |  |
| GET | `/admin/contact` | JWT required | COMMUNICATIONS_MANAGE | global 300/60s |  |
| PATCH | `/admin/contact/:id` | JWT required | COMMUNICATIONS_MANAGE | global 300/60s |  |
| GET | `/admin/content/:entity` | JWT required | - | global 300/60s | per content type: ContentService.assertCan(manage/publish permission of that type) |
| POST | `/admin/content/:entity` | JWT required | - | global 300/60s | per content type: ContentService.assertCan(manage/publish permission of that type) |
| DELETE | `/admin/content/:entity/:id` | JWT required | - | global 300/60s | per content type: ContentService.assertCan(manage/publish permission of that type) |
| GET | `/admin/content/:entity/:id` | JWT required | - | global 300/60s | per content type: ContentService.assertCan(manage/publish permission of that type) |
| PATCH | `/admin/content/:entity/:id` | JWT required | - | global 300/60s | per content type: ContentService.assertCan(manage/publish permission of that type) |
| POST | `/admin/content/:entity/:id/status` | JWT required | - | global 300/60s | per content type: ContentService.assertCan(manage/publish permission of that type) |
| GET | `/admin/dashboard` | JWT required | - | global 300/60s | any admin permission; sections filtered per permission |
| GET | `/admin/events/:id/registrations` | JWT required | EVENTS_VIEW_REGISTRATIONS | global 300/60s |  |
| GET | `/admin/events/:id/registrations.csv` | JWT required | EVENTS_VIEW_REGISTRATIONS | global 300/60s |  |
| POST | `/admin/events/:id/remind` | JWT required | EVENTS_MANAGE | 5/60s |  |
| PATCH | `/admin/events/registrations/:registrationId` | JWT required | EVENTS_MANAGE | global 300/60s |  |
| GET | `/admin/giving/records` | JWT required | FINANCE_VIEW_GIVING | global 300/60s |  |
| GET | `/admin/giving/records/:id` | JWT required | FINANCE_VIEW_GIVING | global 300/60s |  |
| PATCH | `/admin/giving/records/:id` | JWT required | FINANCE_CORRECT_GIVING | global 300/60s |  |
| PATCH | `/admin/giving/records/:id/review` | JWT required | FINANCE_VERIFY_GIVING | global 300/60s |  |
| GET | `/admin/giving/transactions` | JWT required | FINANCE_VIEW_TRANSACTIONS | global 300/60s |  |
| POST | `/admin/notifications/broadcast` | JWT required | - | global 300/60s | communications.manage, or partnership.manage_partners for audience=PARTNERS |
| POST | `/admin/notifications/retry-emails` | JWT required | - | global 300/60s | communications.manage |
| GET | `/admin/partners` | JWT required | PARTNERSHIP_VIEW | global 300/60s |  |
| PATCH | `/admin/partners/:id/status` | JWT required | PARTNERS_MANAGE | global 300/60s |  |
| GET | `/admin/reports/giving` | JWT required | FINANCE_VIEW_REPORTS | global 300/60s |  |
| GET | `/admin/reports/giving.csv` | JWT required | FINANCE_VIEW_REPORTS | global 300/60s |  |
| GET | `/admin/reports/partners` | JWT required | REPORTS_VIEW | global 300/60s |  |
| GET | `/admin/roles` | JWT required | USERS_VIEW | global 300/60s |  |
| GET | `/admin/settings` | JWT required | SETTINGS_MANAGE | global 300/60s |  |
| PUT | `/admin/settings/:key` | JWT required | SETTINGS_MANAGE | global 300/60s |  |
| POST | `/admin/uploads` | JWT required | - | 30/60s | any of content/events/campaigns/communications manage |
| GET | `/admin/users` | JWT required | USERS_VIEW | global 300/60s |  |
| PATCH | `/admin/users/:id/active` | JWT required | USERS_MANAGE | global 300/60s |  |
| PUT | `/admin/users/:id/roles` | JWT required | USERS_MANAGE | global 300/60s |  |
| GET | `/assets/:id` | optional JWT | - | global 300/60s |  |
| POST | `/auth/change-password` | JWT required | - | 10/60s |  |
| POST | `/auth/forgot-password` | NONE (public) | - | 5/60s |  |
| POST | `/auth/login` | NONE (public) | - | 10/60s |  |
| POST | `/auth/logout` | NONE (public) | - | global 300/60s |  |
| GET | `/auth/me` | JWT required | - | global 300/60s |  |
| POST | `/auth/refresh` | NONE (public) | - | 30/60s |  |
| POST | `/auth/register` | NONE (public) | - | 10/60s |  |
| POST | `/auth/reset-password` | NONE (public) | - | 10/60s |  |
| POST | `/contact` | NONE (public) | - | 5/300s |  |
| GET | `/content/:entity` | optional JWT | - | global 300/60s | per content type: ContentService.assertCan(manage/publish permission of that type) |
| GET | `/content/:entity/:key` | optional JWT | - | global 300/60s | per content type: ContentService.assertCan(manage/publish permission of that type) |
| DELETE | `/events/:id/register` | JWT required | - | global 300/60s |  |
| POST | `/events/:id/register` | JWT required | - | 20/60s |  |
| GET | `/events/registrations/mine` | JWT required | - | global 300/60s |  |
| POST | `/giving/intents` | optional JWT | - | 10/60s |  |
| POST | `/giving/manual` | JWT required | - | 20/60s |  |
| PATCH | `/giving/manual/:id` | JWT required | - | global 300/60s |  |
| GET | `/giving/mine` | JWT required | - | global 300/60s |  |
| GET | `/giving/mine/:id/receipt` | JWT required | - | global 300/60s |  |
| GET | `/giving/mine/statement` | JWT required | - | global 300/60s |  |
| GET | `/giving/verify/:reference` | NONE (public) | - | 30/60s |  |
| GET | `/notifications` | JWT required | - | global 300/60s |  |
| POST | `/notifications/:id/read` | JWT required | - | global 300/60s |  |
| POST | `/notifications/read-all` | JWT required | - | global 300/60s |  |
| GET | `/partner/commitments` | JWT required | - | global 300/60s |  |
| POST | `/partner/commitments` | JWT required | - | global 300/60s |  |
| PATCH | `/partner/commitments/:id` | JWT required | - | global 300/60s |  |
| GET | `/partner/dashboard` | JWT required | - | global 300/60s |  |
| GET | `/partnership/applications` | JWT required | - | global 300/60s |  |
| POST | `/partnership/applications` | JWT required | - | 5/60s |  |
| PATCH | `/partnership/applications/:id/review` | JWT required | partnership.approve_application | global 300/60s |  |
| GET | `/partnership/applications/all` | JWT required | PARTNERSHIP_VIEW | global 300/60s |  |
| POST | `/payments/webhooks/paystack` | NONE (public) | - | 300/60s | HMAC-SHA512 signature over the raw body |
| GET | `/resources/:slug/file` | optional JWT | - | global 300/60s |  |
| GET | `/search` | NONE (public) | - | 30/60s |  |
| GET | `/site/home` | NONE (public) | - | global 300/60s |  |
| GET | `/site/settings/:key` | NONE (public) | - | global 300/60s |  |
| POST | `/uploads/giving-proof` | JWT required | - | 10/60s |  |
| PATCH | `/users/me` | JWT required | - | global 300/60s |  |

## Review summary

- Routes under `/admin` with NO authentication: **0** 
- Routes that use `PermissionsGuard` but declare no permission: **0**
- Public (unauthenticated) routes: **13**; optional-JWT routes: **5**

### Public routes (each reviewed)
| Method | Path | Why it is public | Rate limit |
|---|---|---|---|
| GET | `/` | health/hello (NONE (public)) | global 300/60s |
| POST | `/auth/forgot-password` | enumeration-safe (NONE (public)) | 5/60s |
| POST | `/auth/login` | sign-in (NONE (public)) | 10/60s |
| POST | `/auth/logout` | clears own cookie (NONE (public)) | global 300/60s |
| POST | `/auth/refresh` | cookie-authenticated; Origin-checked (NONE (public)) | 30/60s |
| POST | `/auth/register` | account creation (NONE (public)) | 10/60s |
| POST | `/auth/reset-password` | single-use hashed token (NONE (public)) | 10/60s |
| POST | `/contact` | contact form; honeypot (NONE (public)) | 5/300s |
| GET | `/giving/verify/:reference` | return page; asks provider server-side; unguessable reference (NONE (public)) | 30/60s |
| POST | `/payments/webhooks/paystack` | provider callback; signature-verified (NONE (public)) | 300/60s |
| GET | `/search` | public content only (NONE (public)) | 30/60s |
| GET | `/site/home` | public content (NONE (public)) | global 300/60s |
| GET | `/site/settings/:key` | allow-listed keys only (NONE (public)) | global 300/60s |
| GET | `/assets/:id` | PUBLIC assets open; PRIVATE need ownership/staff (optional JWT) | global 300/60s |
| GET | `/content/:entity` | published/public content only (optional JWT) | global 300/60s |
| GET | `/content/:entity/:key` | published/public content only (optional JWT) | global 300/60s |
| POST | `/giving/intents` | guest giving allowed (Blueprint) (optional JWT) | 10/60s |
| GET | `/resources/:slug/file` | access level enforced in handler (optional JWT) | global 300/60s |
