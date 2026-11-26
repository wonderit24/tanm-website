# External configuration you must provide

Nothing below can be set up by the patch. Features that depend on an item are **not operational until it is done**.

| Item | Needed for | What to do | Status in this build |
|---|---|---|---|
| PostgreSQL | everything | Provide `DATABASE_URL` (dev DB first) | NOT TESTED |
| `JWT_SECRET` | sign-in | 32+ random characters; never commit | required |
| `WEB_APP_URL` | CORS, cookie CSRF check, email links | exact site origin, no trailing slash | required |
| Paystack account | online giving | Use **test** keys (`sk_test_...`) first: `PAYSTACK_SECRET_KEY` in `.env`. In the Paystack dashboard set the webhook URL to `https://<api-host>/api/v1/payments/webhooks/paystack` and enable `charge.success`. Locally use a tunnel (for example ngrok) to receive webhooks. **Do not use live keys until you have personally authorised live payments.** | BLOCKED (never run against Paystack) |
| SMTP email | receipts/approvals/reset emails | `SMTP_*`, `MAIL_FROM`, and `pnpm --filter api add nodemailer`. Without it, emails are skipped (in-app notifications still work; password-reset links are NOT delivered). | NOT TESTED |
| File storage | uploads | Local disk (`UPLOAD_DIR`) works for one server. Use a persistent, backed-up path. S3/cloud storage is **not implemented**. | local driver only |
| Reverse proxy / HTTPS | production | Terminate TLS; set `NODE_ENV=production`, `TRUST_PROXY=true`. The refresh cookie is `Secure` in production. | NOT TESTED |
| Backups | production | Schedule `scripts\backup-db.ps1`; copy dumps off-server; test a restore | script NOT TESTED |
| Official logo | branding | Put the file in `apps/web/public/brand/`, set `NEXT_PUBLIC_LOGO_URL`, replace `favicon.ico` | **BLOCKED**: logo not available to the builder |
| Exact brand colours | branding | Change only the CSS variables at the top of `apps/web/app/globals.css` | approximations in use |
| Bank-transfer details | manual giving page | Admin > Settings > "Bank transfer details" (changes are audited) | owner input |
| First admin | admin portal | `SEED_ADMIN_EMAIL`/`SEED_ADMIN_PASSWORD` once, then remove the password | owner input |
