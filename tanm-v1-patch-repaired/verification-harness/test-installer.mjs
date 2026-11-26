import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, sep } from 'node:path';
import { tmpdir } from 'node:os';
const PATCH = process.argv[2], BASE = process.argv[3];
const INSTALLER = join(PATCH, 'tools', 'tanm-installer.mjs');
let pass = 0, fail = 0; const failures = [];
const ok = (c, l, d = '') => { if (c) { pass++; console.log('  PASS ' + l); } else { fail++; failures.push(l); console.log('  FAIL ' + l + (d ? ' :: ' + d : '')); } };
const sha = (b) => createHash('sha256').update(b).digest('hex');
const tree = (dir, skip = (r) => r.startsWith('.git/') || r === '.git' || r.startsWith('.tanm-backup-')) => {
  const m = {}; const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); const rel = p.slice(dir.length + 1).split(sep).join('/'); if (skip(rel)) continue; if (statSync(p).isDirectory()) { m[rel + '/'] = 'dir'; walk(p); } else m[rel] = sha(readFileSync(p)); } }; walk(dir); return m;
};
const diff = (a, b) => { const d = []; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (a[k] !== b[k]) d.push(k); return d; };
const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8' });
const fresh = (opts = {}) => {
  const d = mkdtempSync(join(tmpdir(), 'tanm-inst-')); cpSync(BASE, d, { recursive: true });
  if (opts.mutate) opts.mutate(d);
  if (opts.git !== false) { git(d, 'init', '-q'); git(d, 'config', 'user.email', 't@t'); git(d, 'config', 'user.name', 't'); git(d, 'add', '-A'); git(d, 'commit', '-qm', 'baseline'); }
  return d;
};
const run = (repo, args, env = {}) => { const r = spawnSync('node', [INSTALLER, ...args, '--repo', repo], { encoding: 'utf8', env: { ...process.env, ...env } }); return { code: r.status, out: (r.stdout || '') + (r.stderr || '') }; };
const backupOf = (repo) => readdirSync(repo).find((n) => n.startsWith('.tanm-backup-'));
const manifest = JSON.parse(readFileSync(join(PATCH, 'patch-manifest.json'), 'utf8'));
const T = (n) => console.log('\n# ' + n);

T('1. dry-run changes nothing');
{ const r = fresh(); const before = tree(r); const x = run(r, ['apply', '--dry-run']); ok(x.code === 0, 'exit 0', x.out.slice(-200)); ok(diff(before, tree(r)).length === 0, 'repository byte-identical after dry run'); ok(!backupOf(r) && !existsSync(join(r, '.tanm-v1.installed.json')), 'no backup folder / marker created'); ok(/DRY RUN: nothing was written/.test(x.out), 'says nothing was written'); ok(/Plan: \d+ new file\(s\), 16 replaced/.test(x.out), 'plan reports 16 replaced files', (x.out.match(/Plan:.*/) || [''])[0]); }

T('2. apply installs exactly the patch');
const A = fresh(); const A0 = tree(A);
{ const x = run(A, ['apply']); ok(x.code === 0, 'exit 0', x.out.slice(-300));
  const after = tree(A); const changed = diff(A0, after).filter((k) => !k.endsWith('/'));
  const expected = new Set([...Object.keys(manifest.files), 'package.json', '.gitignore', '.tanm-v1.installed.json']);
  ok(changed.every((k) => expected.has(k)), 'only patch files, package.json, .gitignore and the marker changed', changed.filter((k) => !expected.has(k)).join(','));
  ok(Object.entries(manifest.files).every(([k, v]) => after[k] === v), 'every patch file installed with the exact expected checksum');
  const protectedUntouched = Object.keys(manifest.protected).filter((k) => !(k in manifest.files) && !['package.json', '.gitignore'].includes(k)).every((k) => A0[k] === after[k]);
  ok(protectedUntouched, 'all 46 other existing project files are byte-identical (migrations, prisma.config.ts, jwt.strategy, guards, specs, configs, lockfile)');
  ok(Object.keys(A0).filter((k) => k.startsWith('prisma/migrations/')).every((k) => A0[k] === after[k]) && !Object.keys(after).some((k) => /prisma\/migrations\/2026110/.test(k)), 'existing migrations untouched and the new migration was NOT installed automatically');
  ok(!existsSync(join(A, '.env')), 'no .env created or read');
  const p0 = JSON.parse(readFileSync(join(BASE, 'package.json'), 'utf8')), p1 = JSON.parse(readFileSync(join(A, 'package.json'), 'utf8'));
  ok(JSON.stringify({ ...p1, scripts: 0 }) === JSON.stringify({ ...p0, scripts: 0 }), 'package.json: every key except "scripts" identical (dependencies preserved)');
  ok(Object.entries(p0.scripts).every(([k, v]) => k === 'test' || p1.scripts[k] === v) && p1.scripts.test === 'pnpm --filter api test' && p1.scripts['db:seed'], 'package.json: existing scripts kept, placeholder test replaced, new scripts added');
  const g0 = readFileSync(join(BASE, '.gitignore'), 'utf8'), g1 = readFileSync(join(A, '.gitignore'), 'utf8'); ok(g1.startsWith(g0) && /apps\/api\/uploads\//.test(g1), '.gitignore: original content preserved, lines appended');
  ok(existsSync(join(A, backupOf(A), 'MANIFEST.json')), 'backup MANIFEST.json written');
  const bm = JSON.parse(readFileSync(join(A, backupOf(A), 'MANIFEST.json'), 'utf8')); ok(bm.entries.filter((e) => e.status === 'REPLACED' && e.path !== 'package.json' && e.path !== '.gitignore').length === 16, 'backup lists exactly 16 replaced source files');
  for (const e of bm.entries.filter((e) => e.status === 'REPLACED')) { const orig = readFileSync(join(A, backupOf(A), 'originals', ...e.path.split('/'))); if (sha(orig) !== e.backupSha) { ok(false, 'backup checksum ' + e.path); } }
  ok(true, 'every backed-up original matches its recorded checksum'); }

T('3. verify-install reflects the real installed state');
{ let v = run(A, ['verify-install']); ok(v.code !== 0 && /helmet/.test(v.out), 'fails until the required "helmet" dependency is added (honest)'); 
  const ap = JSON.parse(readFileSync(join(A, 'apps/api/package.json'), 'utf8')); ap.dependencies.helmet = '^8.0.0'; writeFileSync(join(A, 'apps/api/package.json'), JSON.stringify(ap, null, 2));
  v = run(A, ['verify-install']); ok(v.code === 0, 'passes once helmet is declared', v.out.slice(-200));
  writeFileSync(join(A, 'apps/api/src/giving/giving.rules.ts'), '// tampered'); v = run(A, ['verify-install']); ok(v.code !== 0 && /CHANGED\s+apps\/api\/src\/giving\/giving.rules.ts/.test(v.out), 'detects a tampered patch file');
  cpSync(join(PATCH, 'files/apps/api/src/giving/giving.rules.ts'), join(A, 'apps/api/src/giving/giving.rules.ts')); }

T('4. a second apply is refused');
{ const before = tree(A); const x = run(A, ['apply']); ok(x.code !== 0 && /already installed/.test(x.out), 'refused with a clear message'); ok(diff(before, tree(A)).length === 0, 'nothing changed'); }

T('5. rollback restores the repository byte-for-byte');
{ const b = backupOf(A); const dry = run(A, ['rollback', '--backup', b, '--dry-run']); const mid = tree(A); ok(dry.code === 0, 'rollback --dry-run exits 0'); 
  const ap0 = readFileSync(join(A, 'apps/api/package.json'), 'utf8'); 
  const x = run(A, ['rollback', '--backup', b]); ok(x.code === 0, 'rollback exit 0', x.out.slice(-300));
  writeFileSync(join(A, 'apps/api/package.json'), readFileSync(join(BASE, 'apps/api/package.json'))); // undo only my test edit (helmet) for comparison
  const after = tree(A); const d = diff(A0, after); ok(d.length === 0, 'tree identical to the original (files AND directories)', d.slice(0, 6).join(',')); ok(!existsSync(join(A, '.tanm-v1.installed.json')), 'marker removed'); ok(!existsSync(join(A, 'apps/api/src/giving')) && !existsSync(join(A, 'apps/api/src/cms')) && !existsSync(join(A, 'apps/web/components')) && existsSync(join(A, 'docs')), 'directories created by the patch were removed, and your pre-existing (empty) docs/ folder was kept'); ok(existsSync(join(A, b)), 'backup folder kept for you to delete'); }

T('6. apply -> rollback -> apply cycle works again');
{ const x = run(A, ['apply']); ok(x.code === 0, 'second install after rollback succeeds', x.out.slice(-200)); const y = run(A, ['rollback', '--backup', backupOf(A) === undefined ? '' : readdirSync(A).filter((n) => n.startsWith('.tanm-backup-')).sort().pop()]); ok(y.code === 0 && diff(A0, tree(A)).length === 0, 'and rolls back to the original again'); }

T('7. dirty git tree is refused');
{ const r = fresh(); writeFileSync(join(r, 'notes.txt'), 'my uncommitted work'); const before = tree(r); const x = run(r, ['apply']); ok(x.code !== 0 && /uncommitted changes/.test(x.out), 'refused'); ok(diff(before, tree(r)).length === 0, 'nothing changed'); }

T('8. locally modified baseline file: refused, and --force never loses your version');
{ const r = fresh({ mutate: (d) => writeFileSync(join(d, 'apps/web/app/page.tsx'), '// my own homepage work\nexport default function P(){return null}\n') });
  const before = tree(r); const x = run(r, ['apply']); ok(x.code !== 0 && /apps\/web\/app\/page.tsx/.test(x.out) && /changed since the baseline/.test(x.out), 'refused and names the file'); ok(diff(before, tree(r)).length === 0, 'nothing changed');
  const f = run(r, ['apply', '--force']); ok(f.code === 0, '--force proceeds'); ok(readFileSync(join(r, backupOf(r), 'originals/apps/web/app/page.tsx'), 'utf8').includes('my own homepage work'), 'your version is preserved in the backup');
  run(r, ['rollback', '--backup', backupOf(r)]); ok(readFileSync(join(r, 'apps/web/app/page.tsx'), 'utf8').includes('my own homepage work'), 'rollback restores YOUR modified version'); }

T('9. incompatible schema is detected before anything is written');
{ const r = fresh({ mutate: (d) => { const p = join(d, 'prisma/schema.prisma'); writeFileSync(p, readFileSync(p, 'utf8') + '\nmodel CustomThing {\n  id String @id\n  label String\n}\n'); } });
  const before = tree(r); const x = run(r, ['apply']); ok(x.code !== 0 && /CustomThing/.test(x.out) && /not compatible/.test(x.out), 'refused, naming the conflicting model'); ok(diff(before, tree(r)).length === 0, 'nothing changed');
  const r2 = fresh({ mutate: (d) => { const p = join(d, 'prisma/schema.prisma'); writeFileSync(p, readFileSync(p, 'utf8').replace('  firstName               String?\n', '  firstName               String?\n  nickname                String?\n')); } });
  const x2 = run(r2, ['apply']); ok(x2.code !== 0 && /User\.nickname/.test(x2.out), 'a custom extra FIELD on an existing model is also detected'); }

T('10. a file the patch would create that already exists is a conflict');
{ const r = fresh({ mutate: (d) => { mkdirSync(join(d, 'docs'), { recursive: true }); writeFileSync(join(d, 'docs/INSTALLATION-GUIDE.md'), 'my own setup notes'); } });
  const x = run(r, ['apply']); ok(x.code !== 0 && /docs\/INSTALLATION-GUIDE.md/.test(x.out), 'refused, naming docs/INSTALLATION-GUIDE.md'); const f = run(r, ['apply', '--force']); ok(f.code === 0 && readFileSync(join(r, backupOf(r), 'originals/docs/INSTALLATION-GUIDE.md'), 'utf8') === 'my own setup notes', '--force backs up the existing file'); run(r, ['rollback', '--backup', backupOf(r)]); ok(readFileSync(join(r, 'docs/INSTALLATION-GUIDE.md'), 'utf8') === 'my own setup notes', 'rollback restores it'); }

T('11. failure halfway through is rolled back automatically');
{ const r = fresh(); const before = tree(r); const x = run(r, ['apply'], { TANM_INSTALLER_FAIL_AFTER: '40' }); ok(x.code !== 0 && /rolled back/.test(x.out), 'reports a rolled-back failure'); const d = diff(before, tree(r)); ok(d.length === 0, 'repository identical to the original after the failed install', d.slice(0, 5).join(',')); }
{ const r = fresh(); const before = tree(r); const x = run(r, ['apply'], { TANM_INSTALLER_FAIL_AFTER: '2' }); const d = diff(before, tree(r)); ok(x.code !== 0 && d.length === 0, 'also clean when it fails very early'); }

T('12. rollback protects work you did after installing');
{ const r = fresh(); run(r, ['apply']); const b = backupOf(r);
  writeFileSync(join(r, 'docs/INSTALLATION-GUIDE.md'), 'edited by me after install'); writeFileSync(join(r, 'apps/web/app/page.tsx'), '// edited after install'); writeFileSync(join(r, 'my-new-file.txt'), 'unrelated');
  const x = run(r, ['rollback', '--backup', b]); ok(x.code === 0, 'rollback completes'); ok(readFileSync(join(r, 'docs/INSTALLATION-GUIDE.md'), 'utf8') === 'edited by me after install', 'a patch-created file you edited is KEPT, not deleted'); ok(/KEPT/.test(x.out), 'and says so');
  ok(readFileSync(join(r, 'apps/web/app/page.tsx'), 'utf8') === readFileSync(join(BASE, 'apps/web/app/page.tsx'), 'utf8'), 'replaced file restored to the original'); ok(readFileSync(join(r, b, 'rollback-saved/apps/web/app/page.tsx'), 'utf8') === '// edited after install', 'your post-install edit was saved before overwriting'); ok(readFileSync(join(r, 'my-new-file.txt'), 'utf8') === 'unrelated', 'unrelated files are never touched'); }

T('13. a corrupt backup is refused');
{ const r = fresh(); run(r, ['apply']); const b = backupOf(r); writeFileSync(join(r, b, 'originals/apps/web/app/layout.tsx'), 'corrupted'); const x = run(r, ['rollback', '--backup', b]); ok(x.code !== 0 && /corrupt/.test(x.out), 'rollback refuses to restore from a corrupt backup'); }

T('14. wrong folder / not the TANM repository');
{ const d = mkdtempSync(join(tmpdir(), 'tanm-empty-')); const x = run(d, ['apply']); ok(x.code !== 0 && /does not look like the TANM repository/.test(x.out), 'refused with a clear message'); }

T('15. package.json formatting and custom scripts are preserved');
{ const r = fresh({ mutate: (d) => { const raw = JSON.stringify({ ...JSON.parse(readFileSync(join(d, 'package.json'), 'utf8')), scripts: { test: 'vitest run', build: 'my build', custom: 'echo hi' } }, null, 4).replace(/\n/g, '\r\n') + '\r\n'; writeFileSync(join(d, 'package.json'), raw); } });
  run(r, ['apply']); const raw = readFileSync(join(r, 'package.json'), 'utf8'); const p = JSON.parse(raw);
  ok(p.scripts.test === 'vitest run' && p.scripts.build === 'my build' && p.scripts.custom === 'echo hi', 'your existing scripts (even test/build) are NOT overwritten'); ok(p.scripts['dev:api'] && p.scripts['db:seed'], 'missing scripts added'); ok(raw.includes('\r\n') && !/[^\r]\n/.test(raw) && /^\{\r\n {4}"/.test(raw), 'CRLF line endings and 4-space indent preserved'); }

T('16. add-migration is explicit, non-destructive and idempotent');
{ const r = fresh(); const x0 = run(r, ['add-migration']); ok(x0.code !== 0, 'refused before the patch is installed / without confirmation'); run(r, ['apply']); const x1 = run(r, ['add-migration']); ok(x1.code !== 0 && /--confirm-reviewed/.test(x1.out), 'requires --confirm-reviewed');
  const before = tree(r); const x2 = run(r, ['add-migration', '--confirm-reviewed']); ok(x2.code === 0 && existsSync(join(r, 'prisma/migrations/20261101090000_tanm_v1_platform/migration.sql')), 'copies the migration file');
  const after = tree(r); ok(diff(before, after).filter((k) => !k.includes('20261101090000')).length === 0, 'changes nothing else'); const x3 = run(r, ['add-migration', '--confirm-reviewed']); ok(/already present/.test(x3.out), 'idempotent');
  ok(readFileSync(join(r, 'prisma/migrations/20261101090000_tanm_v1_platform/migration.sql'), 'utf8') === readFileSync(join(PATCH, 'migration/20261101090000_tanm_v1_platform/migration.sql'), 'utf8'), 'migration file is byte-identical to the reviewed one'); }

T('17. works without git (file backup is the safety net)');
{ const r = fresh({ git: false }); const before = tree(r); const x = run(r, ['apply']); ok(x.code === 0 && /not a git repository/.test(x.out), 'applies with a warning'); const y = run(r, ['rollback', '--backup', backupOf(r)]); ok(y.code === 0 && diff(before, tree(r)).length === 0, 'and rolls back byte-for-byte'); }

console.log(`\nRESULT: ${pass} passed, ${fail} failed, ${pass + fail} total`);
if (failures.length) { console.log('FAILURES:'); failures.forEach((f) => console.log(' - ' + f)); }
process.exit(fail ? 1 : 0);
