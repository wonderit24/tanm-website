# Files changed

The patch contains **163 files** under `files/`, plus the migration, tools and reports. Nothing is deleted from your repository.

## A. Existing project files REPLACED (originals backed up by the installer)

- `apps/api/prisma/seed.mjs`
- `apps/api/src/app.module.ts`
- `apps/api/src/auth/auth.controller.ts`
- `apps/api/src/auth/auth.module.ts`
- `apps/api/src/auth/auth.service.ts`
- `apps/api/src/auth/dto/login.dto.ts`
- `apps/api/src/auth/dto/register.dto.ts`
- `apps/api/src/main.ts`
- `apps/api/src/partnership/partnership.controller.ts`
- `apps/api/src/partnership/partnership.module.ts`
- `apps/api/src/partnership/partnership.service.ts`
- `apps/web/app/globals.css`
- `apps/web/app/layout.tsx`
- `apps/web/app/page.tsx`
- `apps/web/next.config.ts`
- `prisma/schema.prisma`

Also merged in place (originals backed up): `package.json` (scripts only: dev:api, dev:web, build, lint, test [placeholder only], db:* ), `.gitignore` (lines appended).

## B. Existing project files deliberately NOT touched (48; fingerprinted by `verify-install`)

`prisma.config.ts`, all five migrations in `prisma/migrations/`, `pnpm-lock.yaml` (until you run pnpm), `pnpm-workspace.yaml`, `apps/api/src/{app.controller.ts, app.service.ts, prisma.service.ts}`, `apps/api/src/auth/{jwt-auth.guard.ts, jwt.strategy.ts, permissions.decorator.ts, permissions.guard.ts}`, partnership DTOs, all four original spec files, the e2e test, Vitest/lint/tsconfig/Nest configs, `apps/web` configs and starter assets, `.env` (never read).

## C. NEW files (147)

- `.env.example`
- `README.md`
- `apps/api/src/audit/audit.controller.ts`
- `apps/api/src/audit/audit.module.ts`
- `apps/api/src/audit/audit.service.spec.ts`
- `apps/api/src/audit/audit.service.ts`
- `apps/api/src/auth/auth.password-reset.spec.ts`
- `apps/api/src/auth/auth.service.spec.ts`
- `apps/api/src/auth/dto/password.dto.ts`
- `apps/api/src/auth/permissions.service.ts`
- `apps/api/src/auth/rbac-sync.spec.ts`
- `apps/api/src/cms/cms.module.ts`
- `apps/api/src/cms/content.config.ts`
- `apps/api/src/cms/content.controller.ts`
- `apps/api/src/cms/content.service.spec.ts`
- `apps/api/src/cms/content.service.ts`
- `apps/api/src/cms/content.validate.spec.ts`
- `apps/api/src/cms/content.validate.ts`
- `apps/api/src/cms/site.controller.ts`
- `apps/api/src/common/constants.ts`
- `apps/api/src/common/current-user.decorator.ts`
- `apps/api/src/common/money.ts`
- `apps/api/src/common/optional-jwt-auth.guard.ts`
- `apps/api/src/common/pagination.ts`
- `apps/api/src/common/prisma-exception.filter.ts`
- `apps/api/src/common/prisma.module.ts`
- `apps/api/src/common/rate-limit.guard.spec.ts`
- `apps/api/src/common/rate-limit.guard.ts`
- `apps/api/src/common/slug.util.ts`
- `apps/api/src/common/types.ts`
- `apps/api/src/common/workflow.spec.ts`
- `apps/api/src/common/workflow.ts`
- `apps/api/src/events/events.controller.ts`
- `apps/api/src/events/events.module.ts`
- `apps/api/src/events/events.service.spec.ts`
- `apps/api/src/events/events.service.ts`
- `apps/api/src/giving/dto/giving.dto.ts`
- `apps/api/src/giving/giving.atomicity.spec.ts`
- `apps/api/src/giving/giving.controller.ts`
- `apps/api/src/giving/giving.module.ts`
- `apps/api/src/giving/giving.rules.spec.ts`
- `apps/api/src/giving/giving.rules.ts`
- `apps/api/src/giving/giving.service.ts`
- `apps/api/src/giving/giving.webhook.spec.ts`
- `apps/api/src/mail/mail.module.ts`
- `apps/api/src/mail/mail.service.ts`
- `apps/api/src/media/media.module.ts`
- `apps/api/src/media/uploads.controller.ts`
- `apps/api/src/notifications/notifications.controller.spec.ts`
- `apps/api/src/notifications/notifications.controller.ts`
- `apps/api/src/notifications/notifications.module.ts`
- `apps/api/src/notifications/notifications.service.ts`
- `apps/api/src/partners/partners.controller.ts`
- `apps/api/src/partners/partners.module.ts`
- `apps/api/src/partners/partners.service.spec.ts`
- `apps/api/src/partners/partners.service.ts`
- `apps/api/src/partnership/partnership.workflow.spec.ts`
- `apps/api/src/payments/payment-provider.ts`
- `apps/api/src/payments/paystack.provider.spec.ts`
- `apps/api/src/payments/paystack.provider.ts`
- `apps/api/src/reports/reports.controller.ts`
- `apps/api/src/reports/reports.module.ts`
- `apps/api/src/search/search.controller.ts`
- `apps/api/src/search/search.module.ts`
- `apps/api/src/storage/storage.module.ts`
- `apps/api/src/storage/storage.service.spec.ts`
- `apps/api/src/storage/storage.service.ts`
- `apps/api/src/users/users.controller.ts`
- `apps/api/src/users/users.module.ts`
- `apps/api/src/users/users.service.spec.ts`
- `apps/api/src/users/users.service.ts`
- `apps/api/test/journeys.spec.ts`
- `apps/api/test/support/fake-prisma.ts`
- `apps/api/test/support/world.ts`
- `apps/web/.env.example`
- `apps/web/app/about/page.tsx`
- `apps/web/app/account/page.tsx`
- `apps/web/app/admin/audit/page.tsx`
- `apps/web/app/admin/contact/page.tsx`
- `apps/web/app/admin/content/[entity]/page.tsx`
- `apps/web/app/admin/events/[id]/page.tsx`
- `apps/web/app/admin/giving/page.tsx`
- `apps/web/app/admin/layout.tsx`
- `apps/web/app/admin/notifications/page.tsx`
- `apps/web/app/admin/page.tsx`
- `apps/web/app/admin/partnership/page.tsx`
- `apps/web/app/admin/reports/page.tsx`
- `apps/web/app/admin/settings/page.tsx`
- `apps/web/app/admin/users/page.tsx`
- `apps/web/app/campaigns/[slug]/page.tsx`
- `apps/web/app/campaigns/page.tsx`
- `apps/web/app/contact/page.tsx`
- `apps/web/app/error.tsx`
- `apps/web/app/events/[slug]/page.tsx`
- `apps/web/app/events/page.tsx`
- `apps/web/app/forgot-password/page.tsx`
- `apps/web/app/give/complete/page.tsx`
- `apps/web/app/give/page.tsx`
- `apps/web/app/give/record/page.tsx`
- `apps/web/app/login/page.tsx`
- `apps/web/app/media/[slug]/page.tsx`
- `apps/web/app/media/page.tsx`
- `apps/web/app/ministries/[slug]/page.tsx`
- `apps/web/app/ministries/page.tsx`
- `apps/web/app/not-found.tsx`
- `apps/web/app/p/[slug]/page.tsx`
- `apps/web/app/partner/giving/page.tsx`
- `apps/web/app/partner/page.tsx`
- `apps/web/app/partnership/page.tsx`
- `apps/web/app/receipts/[id]/page.tsx`
- `apps/web/app/register/page.tsx`
- `apps/web/app/reset-password/page.tsx`
- `apps/web/app/resources/[slug]/page.tsx`
- `apps/web/app/resources/page.tsx`
- `apps/web/app/search/page.tsx`
- `apps/web/app/series/[slug]/page.tsx`
- `apps/web/app/series/page.tsx`
- `apps/web/app/testimonies/page.tsx`
- `apps/web/components/Body.tsx`
- `apps/web/components/BrandLogo.tsx`
- `apps/web/components/EventRegister.tsx`
- `apps/web/components/Hub.tsx`
- `apps/web/components/Img.tsx`
- `apps/web/components/ManualGivingForm.tsx`
- `apps/web/components/MemberResources.tsx`
- `apps/web/components/RequireAuth.tsx`
- `apps/web/components/ResourceManager.tsx`
- `apps/web/components/ResourceView.tsx`
- `apps/web/components/SiteChrome.tsx`
- `apps/web/components/ui.tsx`
- `apps/web/lib/admin-schemas.ts`
- `apps/web/lib/api.ts`
- `apps/web/lib/auth-context.tsx`
- `apps/web/lib/format.ts`
- `apps/web/lib/hooks.ts`
- `apps/web/lib/safe-redirect.ts`
- `apps/web/lib/server.ts`
- `apps/web/public/brand/README.txt`
- `docs/ACCESSIBILITY.md`
- `docs/ARCHITECTURE.md`
- `docs/EXTERNAL-CONFIGURATION.md`
- `docs/FINANCE.md`
- `docs/INSTALLATION-GUIDE.md`
- `docs/MIGRATION-REVIEW.md`
- `docs/SECURITY.md`
- `docs/TESTING.md`
- `scripts/backup-db.ps1`

## D. Difference from the reviewed patch (`tanm-v1-patch-reviewed.zip`)

- Added: 14
- Modified: 31
- Removed from the patch: 4 (`apps/api/src/giving/giving.service.spec.ts`, `apps/api/src/partnership/partnership.audit.spec.ts`, `docs/PROGRESS.md`, `docs/SETUP.md`)

### Modified

- `README.md`
- `apps/api/src/audit/audit.service.spec.ts`
- `apps/api/src/audit/audit.service.ts`
- `apps/api/src/auth/permissions.service.ts`
- `apps/api/src/cms/site.controller.ts`
- `apps/api/src/common/rate-limit.guard.ts`
- `apps/api/src/events/events.service.spec.ts`
- `apps/api/src/giving/giving.service.ts`
- `apps/api/src/main.ts`
- `apps/api/src/notifications/notifications.controller.ts`
- `apps/api/src/notifications/notifications.service.ts`
- `apps/api/src/partners/partners.service.ts`
- `apps/api/src/partnership/partnership.service.ts`
- `apps/api/src/users/users.service.spec.ts`
- `apps/api/src/users/users.service.ts`
- `apps/web/.env.example`
- `apps/web/app/admin/layout.tsx`
- `apps/web/app/events/page.tsx`
- `apps/web/app/globals.css`
- `apps/web/app/media/page.tsx`
- `apps/web/app/page.tsx`
- `apps/web/app/resources/page.tsx`
- `apps/web/app/search/page.tsx`
- `apps/web/components/SiteChrome.tsx`
- `apps/web/components/ui.tsx`
- `apps/web/next.config.ts`
- `docs/ARCHITECTURE.md`
- `docs/FINANCE.md`
- `docs/SECURITY.md`
- `docs/TESTING.md`
- `prisma/schema.prisma`

### Added

- `apps/api/src/auth/auth.password-reset.spec.ts`
- `apps/api/src/common/prisma-exception.filter.ts`
- `apps/api/src/giving/giving.atomicity.spec.ts`
- `apps/api/src/giving/giving.webhook.spec.ts`
- `apps/api/src/partnership/partnership.workflow.spec.ts`
- `apps/api/test/journeys.spec.ts`
- `apps/api/test/support/fake-prisma.ts`
- `apps/api/test/support/world.ts`
- `apps/web/components/BrandLogo.tsx`
- `apps/web/public/brand/README.txt`
- `docs/ACCESSIBILITY.md`
- `docs/EXTERNAL-CONFIGURATION.md`
- `docs/INSTALLATION-GUIDE.md`
- `docs/MIGRATION-REVIEW.md`

Outside `files/`: `migration/20261101090000_tanm_v1_platform/migration.sql` (review-only, not installed automatically), `tools/tanm-installer.mjs` (replaces the PowerShell logic), `tools/build-manifest.mjs` (maintainer tool), `patch-manifest.json`, thin PowerShell wrappers, `reports/`.
