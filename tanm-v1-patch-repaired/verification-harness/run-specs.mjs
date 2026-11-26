// Usage: node --import tsx run-specs.mjs <repoRoot> <specFile...>
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const [repo, ...files] = process.argv.slice(2);
const shim = await import(pathToFileURL(resolve(repo, 'node_modules/vitest/index.js')).href);
let pass = 0, fail = 0; const failures = [];
async function runSuite(s, path, before, after) {
  const b = [...before, ...s.before], a = [...s.after, ...after];
  for (const t of s.tests) {
    const label = [...path, s.name, t.name].filter(Boolean).join(' > ');
    try { for (const h of b) await h(); await t.fn(); for (const h of a) await h(); pass++; console.log('  PASS ' + label); }
    catch (e) { fail++; failures.push({ label, message: e.message }); console.log('  FAIL ' + label + '\n       ' + String(e.message).split('\n')[0].slice(0, 400)); for (const h of a) { try { await h(); } catch {} } }
  }
  for (const c of s.children) await runSuite(c, [...path, s.name], b, a);
}
for (const f of files) {
  shim.__reset();
  console.log('\n# ' + f.replace(repo + '/', ''));
  try { await import(pathToFileURL(resolve(f)).href + '?t=' + Date.now()); } catch (e) { fail++; failures.push({ label: f + ' (load)', message: e.message }); console.log('  LOAD ERROR: ' + e.message.split('\n')[0]); continue; }
  await runSuite(shim.__root, [], [], []);
}
console.log(`\nRESULT: ${pass} passed, ${fail} failed, ${pass + fail} total`);
if (failures.length) { console.log('FAILURES:'); failures.forEach((f) => console.log(' - ' + f.label + ': ' + f.message.split('\n')[0])); }
process.exit(fail ? 1 : 0);
