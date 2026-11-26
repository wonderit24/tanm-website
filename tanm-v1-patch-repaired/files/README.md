# TANM Platform

Teens Aflame Network Ministry: public website, accounts, events, ministries, media and resources, partnership, giving, partner portal, admin portal, roles and permissions, notifications, reporting and audit logging.

| Part | Technology | Location |
|---|---|---|
| Website, partner portal, admin portal | Next.js 16, React 19, Tailwind 4 | `apps/web` |
| API (modular monolith) | NestJS 12, Prisma 7, PostgreSQL | `apps/api` |
| Database schema and migrations | Prisma | `prisma/` |

Start with `docs/INSTALLATION-GUIDE.md`. Then `docs/FINANCE.md`, `docs/SECURITY.md`, `docs/TESTING.md`, `docs/MIGRATION-REVIEW.md`, `docs/EXTERNAL-CONFIGURATION.md`, `docs/ACCESSIBILITY.md`, `docs/ARCHITECTURE.md`.

Never commit `.env`. Never use live payment keys without explicit authorisation.
