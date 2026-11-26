// MAINTAINER TOOL (not needed by users): fingerprints the patch files and the pristine baseline repo.
//   node tools/build-manifest.mjs <baseline repo dir>
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const PATCH = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const base = resolve(process.argv[2]);
const sha = (b) => createHash('sha256').update(b).digest('hex');
const norm = (b) => sha(b.includes(0) ? b : Buffer.from(b.toString('utf8').replace(/\r\n/g, '\n')));
const walk = (d, root = d, acc = []) => { for (const n of readdirSync(d)) { if (n === 'node_modules' || n === '.git') continue; const p = join(d, n); statSync(p).isDirectory() ? walk(p, root, acc) : acc.push(p.slice(root.length + 1).split(sep).join('/')); } return acc; };
const files = {}, baseline = {}, prot = {};
const patchFiles = walk(join(PATCH, 'files'));
for (const rel of patchFiles) { files[rel] = sha(readFileSync(join(PATCH, 'files', rel))); if (existsSync(join(base, rel))) baseline[rel] = norm(readFileSync(join(base, rel))); }
const MERGED = new Set(['package.json', '.gitignore']);
for (const rel of walk(base)) if (!(rel in files) && !MERGED.has(rel) && !rel.startsWith('.tanm-')) prot[rel] = norm(readFileSync(join(base, rel)));
writeFileSync(join(PATCH, 'patch-manifest.json'), JSON.stringify({ version: '1.1.0-repaired', files, baseline, protected: prot }, null, 2));
console.log(`manifest: ${patchFiles.length} patch files, ${Object.keys(baseline).length} replace known baseline files, ${Object.keys(prot).length} protected files fingerprinted`);
