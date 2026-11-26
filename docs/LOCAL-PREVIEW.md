# Local website preview

The public site can run by itself for design review. It uses the homepage defaults and empty states when the API is unavailable.

## Start

```powershell
Set-Location "$HOME\Desktop\TANM WEBSITE\tanm-v1-patch-repaired\files\apps\web"
npm run dev
```

Open <http://127.0.0.1:3000> and keep the PowerShell window open. Press `Ctrl+C` in that window to stop the preview.

The existing media-team guide is retained at [`original-local-preview-guide.docx`](original-local-preview-guide.docx). Its project path referred to a folder that was not included with the supplied files, so use the path above for this workspace.

## What works without the API

- Homepage, public navigation, public route layouts, search form shell, and content empty states.
- Local CSS, branding, and responsive menu.

## What needs the API and database

- Sign in, registration, member and partner areas.
- Live events, media, ministries, resource management, giving, and CMS-managed content.

The supplied patch contains API source and Prisma files but not the complete API project setup or a configured database. This preview is not a deployment and does not contain production payment credentials.
