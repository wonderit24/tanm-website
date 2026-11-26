#!/usr/bin/env node
// TANM V1 patch installer. Cross-platform (Node >= 18), no dependencies.
//   node tools/tanm-installer.mjs apply            [--repo DIR] [--dry-run] [--force]
//   node tools/tanm-installer.mjs rollback         --backup DIR [--repo DIR] [--dry-run]
//   node tools/tanm-installer.mjs verify-install   [--repo DIR]
//   node tools/tanm-installer.mjs add-migration    [--repo DIR] --confirm-reviewed
// It never deletes a file it did not create, never touches .env, migrations, or your database.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmdirSync, statSync, unlinkSync, writeFileSync, copyFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PATCH = resolve(HERE, '..');
const FILES = join(PATCH, 'files');
const MARKER = '.tanm-v1.installed.json';

const argv = process.argv.slice(2);
const cmd = argv[0];
const flag = (n) => argv.includes(n);
const opt = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const repo = resolve(opt('--repo') ?? process.cwd());
const DRY = flag('--dry-run'), FORCE = flag('--force');

const out = (m = '') => console.log(m);
const warn = (m) => console.log('WARN   ' + m);
const die = (m, code = 1) => { console.error('\nSTOPPED: ' + m); process.exit(code); };
const posix = (p) => p.split(sep).join('/');
const P = (rel) => join(repo, ...rel.split('/'));
const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const isText = (b) => !b.includes(0);
/** Line-ending tolerant fingerprint (Windows checkouts convert LF to CRLF). Used only to compare against the baseline. */
const shaNorm = (buf) => sha(isText(buf) ? Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n')) : buf);
const walk = (dir, base = dir, acc = []) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, base, acc); else acc.push(posix(p.slice(base.length + 1)));
  }
  return acc;
};
const ensureDir = (d) => mkdirSync(d, { recursive: true });
const stamp = () => new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14).replace(/^(\d{8})(\d{6})$/, '$1-$2');

function loadManifest() {
  const p = join(PATCH, 'patch-manifest.json');
  if (!existsSync(p)) die('patch-manifest.json is missing from the patch folder (corrupt or incomplete download).');
  return JSON.parse(readFileSync(p, 'utf8'));
}

// ---------------------------------------------------------------- schema compatibility
function parseModels(text) {
  const models = {};
  for (const m of text.replace(/\/\/[^\n]*/g, '').matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)) {
    const fields = new Set();
    for (const line of m[2].split('\n')) { const t = line.trim(); if (t && !t.startsWith('@@')) fields.add(t.split(/\s+/)[0]); }
    models[m[1]] = fields;
  }
  return models;
}
function schemaProblems(existingText, patchedText) {
  const a = parseModels(existingText), b = parseModels(patchedText), problems = [];
  for (const [model, fields] of Object.entries(a)) {
    if (!b[model]) { problems.push(`model "${model}" exists in your schema but is NOT in the patch schema (applying would drop it)`); continue; }
    for (const f of fields) if (!b[model].has(f)) problems.push(`field "${model}.${f}" exists in your schema but is NOT in the patch schema`);
  }
  return problems;
}

// ---------------------------------------------------------------- git
function gitDirty() {
  if (!existsSync(join(repo, '.git'))) return null;
  try {
    // The installer's own leftovers (backup folders, marker) must not make the tree look "dirty".
    return execFileSync('git', ['status', '--porcelain'], { cwd: repo, encoding: 'utf8' })
      .split('\n').filter((l) => l.trim() && !l.includes('.tanm-backup-') && !l.includes(MARKER)).join('\n').trim();
  } catch { return null; }
}

// ---------------------------------------------------------------- package.json + .gitignore merges
const ADD_SCRIPTS = {
  'dev:api': 'pnpm --filter api start:dev', 'dev:web': 'pnpm --filter web dev',
  build: 'pnpm --filter api build && pnpm --filter web build', lint: 'pnpm --filter api lint && pnpm --filter web lint',
  'db:validate': 'prisma validate', 'db:generate': 'prisma generate', 'db:migrate:deploy': 'prisma migrate deploy', 'db:seed': 'prisma db seed',
};
const PLACEHOLDER_TEST = 'echo "Error: no test specified" && exit 1';
const GITIGNORE_LINES = ['apps/api/uploads/', 'uploads/', 'backups/', '.tanm-backup-*/', 'tanm-*-report.txt', 'project-tree.txt', '.tanm-v1.installed.json'];

function mergedPackageJson(raw) {
  const indent = /^\{\r?\n( +|\t)"/.exec(raw)?.[1] ?? '  ';
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const pkg = JSON.parse(raw);
  const before = JSON.stringify(pkg);
  pkg.scripts ??= {};
  if (!pkg.scripts.test || pkg.scripts.test === PLACEHOLDER_TEST) pkg.scripts.test = 'pnpm --filter api test';
  for (const [k, v] of Object.entries(ADD_SCRIPTS)) if (!(k in pkg.scripts)) pkg.scripts[k] = v;
  if (JSON.stringify(pkg) === before) return null;
  return JSON.stringify(pkg, null, indent).replace(/\n/g, eol) + eol;
}
function mergedGitignore(raw) {
  const have = new Set(raw.split(/\r?\n/).map((l) => l.trim()));
  const missing = GITIGNORE_LINES.filter((l) => !have.has(l));
  if (!missing.length) return null;
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  return raw + (raw.endsWith('\n') || raw === '' ? '' : eol) + eol + '# TANM V1' + eol + missing.join(eol) + eol;
}

// ---------------------------------------------------------------- apply
function plan(manifest) {
  const items = [], conflicts = [];
  for (const [rel, installedSha] of Object.entries(manifest.files)) {
    const target = P(rel);
    if (!existsSync(target)) { items.push({ rel, kind: 'NEW', installedSha }); continue; }
    const current = readFileSync(target);
    const baseline = manifest.baseline[rel];
    if (baseline === undefined) { items.push({ rel, kind: 'REPLACE', installedSha, conflict: 'a file already exists at this path that is not part of the known baseline' }); conflicts.push(rel); continue; }
    if (shaNorm(current) === baseline) items.push({ rel, kind: 'REPLACE', installedSha });
    else if (sha(current) === installedSha) items.push({ rel, kind: 'SAME', installedSha });
    else { items.push({ rel, kind: 'REPLACE', installedSha, conflict: 'this file has been changed since the baseline the patch was built from' }); conflicts.push(rel); }
  }
  return { items, conflicts };
}

function preflight(manifest) {
  for (const need of ['pnpm-workspace.yaml', 'package.json', 'prisma/schema.prisma', 'apps/api/package.json', 'apps/web/package.json', 'apps/api/src/app.module.ts'])
    if (!existsSync(P(need))) die(`This does not look like the TANM repository root (missing ${need}). Run from the repo root or pass --repo.`);
  if (existsSync(P(MARKER)) && !FORCE) die(`The patch is already installed here (${MARKER}). Roll it back first (see docs), or use --force to reinstall over it.`);
  const problems = schemaProblems(readFileSync(P('prisma/schema.prisma'), 'utf8'), readFileSync(join(FILES, 'prisma/schema.prisma'), 'utf8'));
  if (problems.length && !FORCE) die('Your Prisma schema is not compatible with this patch:\n  - ' + problems.join('\n  - ') + '\nNothing was changed. Send these lines to the maintainer.');
  if (problems.length) warn('FORCED over schema incompatibilities: ' + problems.join('; '));
  const dirty = gitDirty();
  if (dirty && !FORCE) die('Your git working tree has uncommitted changes:\n' + dirty.split('\n').slice(0, 15).map((l) => '  ' + l).join('\n') + '\nCommit or stash them first:\n  git add -A\n  git commit -m "Baseline before TANM V1 patch"\n(or use --force; a full file backup is made either way)');
  if (dirty === null && !existsSync(join(repo, '.git'))) warn('This folder is not a git repository; the file backup is your only safety net.');
}

function apply() {
  const manifest = loadManifest();
  preflight(manifest);
  const { items, conflicts } = plan(manifest);
  if (conflicts.length && !FORCE) die('These files would overwrite content that is not the baseline this patch expects:\n' + items.filter((i) => i.conflict).map((i) => `  - ${i.rel}: ${i.conflict}`).join('\n') + '\nYour versions are NOT lost if you proceed with --force (they are backed up), but review them first.');

  out(`Repository: ${repo}`);
  for (const it of items) out(`${it.kind.padEnd(8)} ${it.rel}${it.conflict ? '   (FORCED: ' + it.conflict + ')' : ''}`);
  const pkgRaw = readFileSync(P('package.json'), 'utf8'), pkgNew = mergedPackageJson(pkgRaw);
  const giRaw = existsSync(P('.gitignore')) ? readFileSync(P('.gitignore'), 'utf8') : null, giNew = mergedGitignore(giRaw ?? '');
  out(`${pkgNew ? 'MERGE   ' : 'SAME    '} package.json (scripts only)`);
  out(`${giNew ? 'APPEND  ' : 'SAME    '} .gitignore`);
  const nNew = items.filter((i) => i.kind === 'NEW').length, nRep = items.filter((i) => i.kind === 'REPLACE').length;
  out(`\nPlan: ${nNew} new file(s), ${nRep} replaced, ${items.length - nNew - nRep} already identical, ${(pkgNew ? 1 : 0) + (giNew ? 1 : 0)} merged.`);
  if (DRY) { out('DRY RUN: nothing was written.'); return; }

  const backup = join(repo, `.tanm-backup-${stamp()}`);
  const bm = { version: manifest.version, repo, createdAt: new Date().toISOString(), entries: [], createdDirs: [] };
  const flush = () => writeFileSync(join(backup, 'MANIFEST.json'), JSON.stringify(bm, null, 2));
  ensureDir(join(backup, 'originals'));
  const mkdirTracked = (dir) => { const missing = []; let d = dir; while (!existsSync(d) && d !== repo && d.startsWith(repo)) { missing.push(d); d = dirname(d); } ensureDir(dir); for (const m of missing.reverse()) bm.createdDirs.push(posix(m.slice(repo.length + 1))); };
  let done = 0; const failAfter = Number(process.env.TANM_INSTALLER_FAIL_AFTER ?? 0);
  const step = () => { done += 1; if (failAfter && done >= failAfter) throw new Error('Injected failure (test) after step ' + done); };
  try {
    for (const it of items) {
      if (it.kind === 'SAME') continue;
      const target = P(it.rel);
      if (it.kind === 'REPLACE') {
        const orig = readFileSync(target);
        const bpath = join(backup, 'originals', ...it.rel.split('/'));
        ensureDir(dirname(bpath)); writeFileSync(bpath, orig);
        bm.entries.push({ path: it.rel, status: 'REPLACED', backupSha: sha(orig), installedSha: it.installedSha });
      } else bm.entries.push({ path: it.rel, status: 'NEW', installedSha: it.installedSha });
      flush(); mkdirTracked(dirname(target));
      copyFileSync(join(FILES, ...it.rel.split('/')), target); step();
    }
    for (const [rel, raw, merged] of [['package.json', pkgRaw, pkgNew], ['.gitignore', giRaw, giNew]]) {
      if (!merged) continue;
      if (raw !== null) { const bpath = join(backup, 'originals', rel); ensureDir(dirname(bpath)); writeFileSync(bpath, raw); bm.entries.push({ path: rel, status: 'REPLACED', backupSha: sha(Buffer.from(raw)), installedSha: sha(Buffer.from(merged)) }); }
      else bm.entries.push({ path: rel, status: 'NEW', installedSha: sha(Buffer.from(merged)) });
      flush(); writeFileSync(P(rel), merged); step();
    }
    writeFileSync(P(MARKER), JSON.stringify({ version: manifest.version, backup: posix(backup.slice(repo.length + 1)), installedAt: new Date().toISOString() }, null, 2));
    bm.entries.push({ path: MARKER, status: 'NEW', installedSha: null }); flush();
  } catch (e) {
    console.error('\nINSTALL FAILED: ' + e.message + '\nRestoring the original state automatically...');
    flush(); doRollback(backup, { quiet: true, keepBackup: true });
    die('The install was rolled back. Your project is as it was. Details: ' + e.message);
  }
  out(`\nDONE. Backup of everything replaced: ${backup}`);
  out(`Undo at any time:  node tools/tanm-installer.mjs rollback --backup "${backup}"`);
  out('Next: see docs/INSTALLATION-GUIDE.md (packages, .env, migration review, seed, verify).');
}

// ---------------------------------------------------------------- rollback
function doRollback(backup, { quiet = false, keepBackup = true } = {}) {
  const mpath = join(backup, 'MANIFEST.json');
  if (!existsSync(mpath)) die(`No MANIFEST.json in ${backup}`);
  const bm = JSON.parse(readFileSync(mpath, 'utf8'));
  const log = quiet ? () => {} : out;
  const saved = join(backup, 'rollback-saved');
  let restored = 0, removed = 0, kept = 0;
  for (const e of [...bm.entries].reverse()) {
    const target = P(e.path);
    if (e.status === 'REPLACED') {
      const src = join(backup, 'originals', ...e.path.split('/'));
      if (!existsSync(src)) { warn(`backup copy missing for ${e.path}; leaving the current file`); kept++; continue; }
      const orig = readFileSync(src);
      if (sha(orig) !== e.backupSha) die(`Backup copy of ${e.path} is corrupt (checksum mismatch). Refusing to restore it.`);
      if (existsSync(target)) {
        const cur = readFileSync(target);
        if (e.installedSha && sha(cur) !== e.installedSha) { const s = join(saved, ...e.path.split('/')); ensureDir(dirname(s)); writeFileSync(s, cur); warn(`${e.path} was edited after install; your edited copy was saved to ${posix(s.slice(repo.length + 1))} before restoring`); }
      }
      if (!DRY) { ensureDir(dirname(target)); writeFileSync(target, orig); }
      log(`RESTORE  ${e.path}`); restored++;
    } else if (e.status === 'NEW') {
      if (!existsSync(target)) continue;
      const cur = readFileSync(target);
      if (e.installedSha && sha(cur) !== e.installedSha) { warn(`${e.path} was created by the patch but has been edited since; KEPT (not deleted)`); kept++; continue; }
      if (!DRY) unlinkSync(target);
      log(`REMOVE   ${e.path}`); removed++;
    }
  }
  if (!DRY) for (const d of [...(bm.createdDirs ?? [])].sort((a, b) => b.length - a.length)) {
    const dir = P(d);
    try { if (existsSync(dir) && readdirSync(dir).length === 0) rmdirSync(dir); } catch { /* not empty or in use: leave it */ }
  }
  if (!quiet) out(`\nRollback ${DRY ? '(dry run) ' : ''}complete: ${restored} restored, ${removed} removed, ${kept} kept untouched. Backup folder kept: ${backup}`);
}
function rollback() {
  const b = opt('--backup'); if (!b) die('Usage: rollback --backup <backup folder>');
  doRollback(resolve(repo, b));
}

// ---------------------------------------------------------------- verify-install
function verifyInstall() {
  const manifest = loadManifest();
  if (!existsSync(P(MARKER))) die('The patch is not installed here (no ' + MARKER + ').', 2);
  let bad = 0, ok = 0;
  const pkgMerged = new Set(['package.json', '.gitignore']);
  for (const [rel, expected] of Object.entries(manifest.files)) {
    if (!existsSync(P(rel))) { out(`MISSING  ${rel}`); bad++; continue; }
    if (sha(readFileSync(P(rel))) !== expected && !pkgMerged.has(rel)) { out(`CHANGED  ${rel} (differs from the patch version)`); bad++; } else ok++;
  }
  let protectedChanged = 0;
  for (const [rel, base] of Object.entries(manifest.protected)) if (existsSync(P(rel)) && shaNorm(readFileSync(P(rel))) !== base) { out(`NOTE     untouched project file differs from baseline: ${rel}`); protectedChanged++; }
  for (const rel of Object.keys(manifest.protected)) if (!existsSync(P(rel))) { out(`MISSING  untouched project file is gone: ${rel}`); bad++; }
  const pkg = JSON.parse(readFileSync(P('package.json'), 'utf8'));
  for (const k of ['dev:api', 'dev:web', 'build', 'lint', 'test', 'db:validate']) if (!pkg.scripts?.[k]) { out(`MISSING  package.json script "${k}"`); bad++; }
  const api = JSON.parse(readFileSync(P('apps/api/package.json'), 'utf8'));
  if (!api.dependencies?.helmet) { out('MISSING  dependency "helmet" in apps/api (run: pnpm --filter api add helmet)'); bad++; }
  out(`\nverify-install: ${ok} patch files present and identical, ${bad} problem(s), ${protectedChanged} protected-file note(s).`);
  process.exit(bad ? 1 : 0);
}

// ---------------------------------------------------------------- add-migration (explicit, after review)
function addMigration() {
  if (!flag('--confirm-reviewed')) die('Add --confirm-reviewed to confirm you have read docs/MIGRATION-REVIEW.md and verified the SQL. This copies the migration FILE only; it does not run it.');
  if (!existsSync(P(MARKER))) die('Install the patch first (the migration matches the patched schema).');
  const root = join(PATCH, 'migration');
  const names = readdirSync(root);
  for (const n of names) {
    const dest = join(P('prisma/migrations'), n);
    if (existsSync(dest)) { out(`SAME     prisma/migrations/${n} already present`); continue; }
    ensureDir(dest); copyFileSync(join(root, n, 'migration.sql'), join(dest, 'migration.sql'));
    out(`ADDED    prisma/migrations/${n}/migration.sql  (NOT applied)`);
  }
  out('Apply it yourself on a development database first: pnpm exec prisma migrate deploy');
}

switch (cmd) {
  case 'apply': apply(); break;
  case 'rollback': rollback(); break;
  case 'verify-install': verifyInstall(); break;
  case 'add-migration': addMigration(); break;
  default: out('Usage: node tools/tanm-installer.mjs <apply|rollback|verify-install|add-migration> [--repo DIR] [--dry-run] [--force]'); process.exit(cmd ? 1 : 0);
}
