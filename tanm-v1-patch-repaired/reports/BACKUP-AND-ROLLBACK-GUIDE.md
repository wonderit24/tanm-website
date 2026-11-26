# Backup and rollback guide

## What is backed up automatically
Before changing anything, `apply` copies **every file it replaces** (and the original `package.json` and `.gitignore`) into `.tanm-backup-<timestamp>\originals\`, with a `MANIFEST.json` recording each file's SHA-256 before and after. If the install fails part-way it restores everything automatically and tells you.

## What is NOT backed up by the installer
Your database. Take your own backup first: `pg_dump -Fc -h localhost -U <user> -f tanm-before-v1.dump <db>`. The installer never runs any database command.

## Roll back the files
```powershell
node "<patch>\tools\tanm-installer.mjs" rollback --repo . --backup .tanm-backup-<timestamp> --dry-run    # preview
node "<patch>\tools\tanm-installer.mjs" rollback --repo . --backup .tanm-backup-<timestamp>
```
Behaviour (each verified by an executed test):
- Restores every replaced file from the backup, after checking its checksum. A corrupt backup copy is **refused**.
- Deletes only files the patch created, and only if they are still exactly as installed. A created file you have since edited is **kept** and reported.
- If you edited a replaced file after installing, your edited copy is first **saved** to `.tanm-backup-<timestamp>\rollback-saved\` before the original is restored.
- Removes only directories the installer created, and only when empty. Your own folders (including the empty `docs\` and `packages\*` you already had) stay.
- Files that are not part of the patch are never touched. The backup folder is kept; delete it when you are satisfied.
- Result on a disposable copy of your repository: the file tree was **byte-identical** to the original after install then rollback, including after a failed install and after an install forced over your local modifications.

## Roll back packages
`pnpm-lock.yaml` and `apps/api/package.json` change when you run `pnpm --filter api add helmet`. Revert with `git checkout -- pnpm-lock.yaml apps/api/package.json` (they were committed in step 1), then `pnpm install`.

## Roll back the database migration
Prisma cannot reverse an applied migration. Two options:
1. Restore the `pg_dump` taken before applying (`pg_restore -c -d <db> tanm-before-v1.dump`), then delete the new `prisma\migrations\20261101090000_tanm_v1_platform` folder.
2. Because the migration is purely additive, you may leave the new tables in place unused; nothing existing depends on them.

## Recovery drill (recommended before production)
Install into a disposable copy and a scratch database, apply the migration, then restore the dump and run rollback. Confirm the application starts at each stage.

## Evidence
`evidence/installer-tests.txt` (65 checks), `evidence/installer-mutation-testing.txt` (10/10). Limits: Linux paths only; Windows and the PowerShell wrappers NOT TESTED.
