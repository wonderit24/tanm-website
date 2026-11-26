import shutil, subprocess, re, os
SRC='/work/patch'; M=[
 ("I1 schema compatibility check disabled","if (problems.length && !FORCE) die(","if (false) die("),
 ("I2 backup checksum not verified before restore","if (sha(orig) !== e.backupSha) die(","if (false) die("),
 ("I3 rollback deletes files you edited after install","if (e.installedSha && sha(cur) !== e.installedSha) { warn(`${e.path} was created by the patch but has been edited since; KEPT (not deleted)`); kept++; continue; }",""),
 ("I4 dirty git tree not enforced","if (dirty && !FORCE) die(","if (false) die("),
 ("I5 locally-modified files overwritten without --force","if (conflicts.length && !FORCE) die(","if (false) die("),
 ("I6 dry-run still writes","if (DRY) { out('DRY RUN: nothing was written.'); return; }",""),
 ("I7 no automatic rollback on failure","flush(); doRollback(backup, { quiet: true, keepBackup: true });",""),
 ("I8 post-install edits not saved before restore","const s = join(saved, ...e.path.split('/')); ensureDir(dirname(s)); writeFileSync(s, cur);","const s = ''; "),
 ("I9 created directories not removed","if (existsSync(dir) && readdirSync(dir).length === 0) rmdirSync(dir);",""),
 ("I10 package.json existing scripts overwritten","for (const [k, v] of Object.entries(ADD_SCRIPTS)) if (!(k in pkg.scripts)) pkg.scripts[k] = v;","for (const [k, v] of Object.entries(ADD_SCRIPTS)) pkg.scripts[k] = v;"),
]
killed=0
for name,old,new in M:
    shutil.rmtree('/work/run/inst-mut',ignore_errors=True); shutil.copytree(SRC,'/work/run/inst-mut')
    p='/work/run/inst-mut/tools/tanm-installer.mjs'; s=open(p).read()
    if old not in s: print("PATTERN NOT FOUND:",name); continue
    open(p,'w').write(s.replace(old,new,1))
    r=subprocess.run(['node','/work/harness/test-installer.mjs','/work/run/inst-mut','/work/orig'],capture_output=True,text=True,timeout=600)
    m=re.search(r'RESULT: (\d+) passed, (\d+) failed',r.stdout)
    bad=int(m.group(2)) if m else 999
    first=[l.strip() for l in r.stdout.splitlines() if l.strip().startswith('FAIL')][:1]
    if bad>0: killed+=1; print(f"KILLED   {name} ({bad} failing; {first[0][:90] if first else ''})")
    else: print(f"SURVIVED {name}")
print(f"\nINSTALLER MUTATION SCORE: {killed}/{len(M)} killed")
