# Patch package map

This folder is a repairable patch package, not the original application repository. Keep its root layout intact for the apply and rollback tools.

The web payload in this working copy has been edited for the standalone preview and navigation cleanup. Its original input ZIP is preserved in the workspace `archives` folder; use that archive when an unchanged copy of the patch is needed for another developer or a full project checkout.

```text
tanm-v1-patch-repaired/
├── files/                  # Application and database files delivered by the patch
│   ├── apps/web/           # Runnable public website preview
│   ├── apps/api/           # API source overlay; needs the original project setup
│   ├── prisma/             # Schema and migrations
│   ├── docs/               # Platform and operations documents
│   └── scripts/            # Operational scripts
├── migration/              # Migration package used by the patch
├── reports/                # Review and verification reports
├── tools/                  # Installer implementation
├── verification-harness/   # Isolated patch verification support
├── patch-manifest.json     # Expected file fingerprints and patch metadata
├── apply-tanm-v1.ps1       # Applies patch to a full project
├── rollback-tanm-v1.ps1    # Reverts an applied patch backup
└── verify-tanm-v1.ps1      # Verifies an installed patch
```

### For website edits

- Routes and page content: `files/apps/web/app/`
- Shared navigation and shell: `files/apps/web/components/SiteChrome.tsx`
- Reusable buttons, cards, form fields: `files/apps/web/components/ui.tsx`
- Shared colors and layout styles: `files/apps/web/app/globals.css`
- API client and session state: `files/apps/web/lib/`

### Safe workflow

Use `files/apps/web/README.md` for the local visual preview. Do not run `apply-tanm-v1.ps1` against this patch folder: it expects a separate, complete application repository. Review the installation, migration, backup, and security documents before applying a patch to any real deployment.
