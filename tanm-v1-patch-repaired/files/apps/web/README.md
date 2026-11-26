# TANM website preview

This is the public Next.js website. For the shortest start guide, use the workspace [README](../../../../README.md).

## Run locally

From the workspace root, double-click `START-WEBSITE-PREVIEW.cmd`. It installs the web dependencies on first run, launches the preview in the background, and opens <http://127.0.0.1:3000> when ready. Double-click `STOP-WEBSITE-PREVIEW.cmd` to stop it. Startup logs are written to the root `.preview/` folder. For manual development, run `npm install` and `npm run dev` in this directory.

## Deploy on Vercel

Import the GitHub repository with the Vercel link in the workspace root README. Set **Root Directory** to this app directory (`tanm-v1-patch-repaired/files/apps/web`) and keep Vercel's detected Next.js build settings. `API_URL` and `NEXT_PUBLIC_API_URL` are only needed when a separately deployed API is available; without it, this deployment renders the public pages with default copy and empty states.

## Route map

| Route | Purpose |
| --- | --- |
| `/` | Home and first steps into the ministry |
| `/about` | Mission and ministry information |
| `/ministries` | Ministry directory |
| `/events` | Upcoming and past gatherings |
| `/media` and `/series` | Media library and teaching series |
| `/testimonies` | Community stories |
| `/resources` | Public resources |
| `/partnership`, `/campaigns`, `/give` | Support and giving |
| `/contact` | Contact details and form |
| `/login`, `/register`, `/account` | Member access |
| `/partner` | Partner area |
| `/admin` | Staff tools; separate protected shell |

The header keeps the four most-used destinations visible, groups less-used destinations under **More**, and repeats the full directory in the mobile menu. Breadcrumbs show the current route and provide links back to its parent sections.

## API behavior

The site reads public content from `API_URL` (defaults to `http://localhost:4000/api/v1`). When the API is not running, the public pages display their default copy and empty states. Authentication, live content, forms, and giving require a configured API and database. The supplied workspace copy does not include the API's package manifest, database migrations, or a local PostgreSQL service, so these features are not runnable from this preview package alone.
