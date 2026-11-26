# TANM website workspace

Start here when opening this folder. The runnable browser preview lives in `tanm-v1-patch-repaired/files/apps/web`.

## Preview the website

1. Double-click [`START-WEBSITE-PREVIEW.cmd`](START-WEBSITE-PREVIEW.cmd). On first run it installs website dependencies if needed, starts the preview in the background, waits until the homepage responds, and opens your browser. No terminal needs to stay open.
2. To close the background preview, double-click [`STOP-WEBSITE-PREVIEW.cmd`](STOP-WEBSITE-PREVIEW.cmd).
3. If startup reports an error, check the logs in `.preview/` (`server-error.log` and `install-error.log`).

The homepage is `app/page.tsx` in the web app, and public routes can be previewed without the API. The website source, API source, and PostgreSQL schema are present. However, this extracted patch package is not a complete runnable platform checkout: the API package manifest, Prisma migrations, and local PostgreSQL service are absent here. So login, live database content, forms, giving, and admin data are not connected in this preview. Follow the source installation guide only after restoring the full platform repository and provisioning a development database; do not apply migrations against a live database from this extracted patch.

## Where things belong

| Folder | What it contains |
| --- | --- |
| `tanm-v1-patch-repaired/files/apps/web` | Next.js website source and local preview setup |
| `tanm-v1-patch-repaired/files/apps/api` | API source supplied in the patch; this copy is missing its package manifest |
| `tanm-v1-patch-repaired/files/prisma` | PostgreSQL schema; migration history is not included in this extracted copy |
| `tanm-v1-patch-repaired/files/docs` | Platform, installation, security, and operations documentation |
| `tanm-v1-patch-repaired/tools` | Patch apply, rollback, and verification utilities |
| `tanm-v1-patch-repaired/reports` | Repair, review, and verification reports |
| `archives` | Original ZIP packages retained for reference |
| `docs` | Preview instructions retained from the media team |

## Important

This workspace contains a patch package, not the original full monorepo. Keep the `files` folder and the patch scripts together; the patch manifest depends on that layout. The web payload in the extracted working copy has been edited for the preview, so use the unchanged ZIP in `archives` if a pristine patch is needed. Do not run the patch installer or a database migration just to preview the website.

For the web-specific route map and commands, see [`apps/web/README.md`](tanm-v1-patch-repaired/files/apps/web/README.md). For the folder map inside the patch, see [`PROJECT-STRUCTURE.md`](tanm-v1-patch-repaired/PROJECT-STRUCTURE.md).
