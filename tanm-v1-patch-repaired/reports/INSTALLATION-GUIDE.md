# Installation guide (Windows PowerShell)

Work through this in order, on a **development** machine and a **development** database first. Nothing here touches production.
Every command is run from the repository root (for example `C:\Users\User\tanm-platform`) unless stated.

## 0. What the installer does and does not do

- Copies the patch files in, **backing up every file it replaces** (with checksums) into `.tanm-backup-<timestamp>\`.
- Adds scripts to the root `package.json` and lines to `.gitignore` (existing entries are never overwritten).
- **Refuses** to continue if: git has uncommitted changes, a file it would replace has been changed by you since the baseline, a file it would create already exists, or your Prisma schema contains models/fields the patch schema lacks.
- Rolls itself back automatically if it fails part-way.
- Does **not**: read or create `.env`, touch your migrations, run any database command, install packages, or delete any file it did not create.

## 1. Prepare

```powershell
Remove-Item tanm-batch*-report.txt, project-tree.txt -ErrorAction SilentlyContinue
git add -A
git commit -m "Baseline before TANM V1 patch"
git status                      # must say: nothing to commit, working tree clean
pg_dump -Fc -h localhost -U <db-user> -f tanm-before-v1.dump <db-name>     # database safety copy
```

## 2. Preview, then apply

Extract the patch ZIP somewhere (for example `C:\Users\User\Downloads\tanm-v1-patch-repaired`). Then:

```powershell
$patch = "C:\Users\User\Downloads\tanm-v1-patch-repaired"
node "$patch\tools\tanm-installer.mjs" apply --repo . --dry-run     # prints the plan; changes nothing
node "$patch\tools\tanm-installer.mjs" apply --repo .               # applies
git status                                                          # review exactly what changed
```

(`powershell -ExecutionPolicy Bypass -File "$patch\apply-tanm-v1.ps1" -DryRun` does the same thing.)

If it stops with a message, nothing was changed. Read the message; do not use `--force` until you understand it.

## 3. Install packages

```powershell
pnpm --filter api add helmet            # required: security headers
pnpm --filter api add nodemailer        # optional: only if you will configure SMTP email
pnpm install                            # then commit pnpm-lock.yaml so the lockfile change is reproducible
```

## 4. Environment (never paste real values anywhere)

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
Copy-Item apps\web\.env.example apps\web\.env.local
notepad .env
```

See `docs/EXTERNAL-CONFIGURATION.md` for each variable. Generate `JWT_SECRET` with:
`$b = New-Object byte[] 48; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)`

## 5. Database migration (review first; development database only)

The new migration is **not** installed automatically. Read `docs/MIGRATION-REVIEW.md`, then:

```powershell
pnpm exec prisma validate
node "$patch\tools\tanm-installer.mjs" add-migration --repo . --confirm-reviewed   # copies the SQL file only; does not run it
pnpm exec prisma generate
```

Prove the migration history reproduces the schema exactly (uses a throw-away scratch database):

```powershell
pnpm exec prisma migrate diff --from-migrations prisma/migrations --to-schema prisma/schema.prisma --shadow-database-url "<URL of an EMPTY scratch database>" --exit-code
```

Exit code **0** means identical. Any printed difference: stop and send it to the maintainer. (Prisma 7 may rename flags; run `pnpm exec prisma migrate diff --help` if this is rejected.)

Only then, on the development database, after the `pg_dump` above:

```powershell
pnpm exec prisma migrate deploy
```

Never run `prisma migrate reset` or `db push`. If Prisma ever offers to reset the database, answer **No**.

## 6. Seed roles and the first admin

Set `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` (12+ characters) in `.env`, run, then **delete the password line**:

```powershell
pnpm exec prisma db seed
```

## 7. Run

```powershell
pnpm dev:api        # terminal 1 -> http://localhost:4000/api/v1
pnpm dev:web        # terminal 2 -> http://localhost:3000
```

## 8. Verify

```powershell
powershell -ExecutionPolicy Bypass -File "$patch\verify-tanm-v1.ps1"
```

This checks the installed files against the patch fingerprints, then runs the real install, Prisma, build, test and lint commands and writes `tanm-verify-report.txt` with PASS/FAIL from each command's exit code. Then do the manual walkthrough in `docs/TESTING.md` using **Paystack test keys only**.

## 9. Undo

See the backup and rollback section of the maintainer's `BACKUP-AND-ROLLBACK-GUIDE.md`. In short:

```powershell
node "$patch\tools\tanm-installer.mjs" rollback --repo . --backup .tanm-backup-<timestamp>
```

The database migration is **not** undone by this. To undo it, restore the `pg_dump` from step 1.
