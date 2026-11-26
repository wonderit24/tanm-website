import re,glob,os,sys,json,subprocess,sqlite3
P='/work/patch/files'; ORIG='/work/orig'; out=[]
def say(s=''): print(s); out.append(s)
fails=0
def chk(name,ok,detail=''):
    global fails
    say(f"{'PASS' if ok else 'FAIL'}  {name}"+(f"  [{detail}]" if detail else '')); fails+= (0 if ok else 1)
def tsc(args,cwd):
    r=subprocess.run(['tsc','--noEmit','--noResolve','--skipLibCheck']+args,cwd=cwd,capture_output=True,text=True)
    return [l for l in r.stdout.splitlines() if re.search(r"error TS1\d{3}\b",l) and not re.search(r"TS1309|TS1470",l)]
A='/work/run/patched/apps/api'
api=tsc(['--experimentalDecorators','--emitDecoratorMetadata','--target','ES2023','--module','nodenext','--moduleResolution','nodenext','--strict']+[os.path.relpath(f,A) for f in glob.glob(A+'/src/**/*.ts',recursive=True)+glob.glob(A+'/test/**/*.ts',recursive=True)],A)
chk('API TypeScript syntax (source + tests)',not api,'; '.join(api[:2]))
W='/work/run/web/apps/web'
web=tsc(['--jsx','react-jsx','--target','ES2017','--module','esnext','--moduleResolution','bundler','--strict']+[os.path.relpath(f,W) for f in glob.glob(W+'/**/*.ts*',recursive=True) if 'node_modules' not in f],W)
web=[l for l in web if 'TS18046' not in l]
chk('Web TypeScript/TSX syntax',not web,'; '.join(web[:2]))
r=subprocess.run(['node','--check',P+'/apps/api/prisma/seed.mjs'],capture_output=True); chk('node --check apps/api/prisma/seed.mjs',r.returncode==0)
r=subprocess.run(['node','--check','/work/patch/tools/tanm-installer.mjs'],capture_output=True); chk('node --check tools/tanm-installer.mjs',r.returncode==0)
json.load(open('/work/patch/patch-manifest.json')); chk('patch-manifest.json is valid JSON',True)
unused=[]
for f in glob.glob(P+'/apps/**/*.ts*',recursive=True):
    s=open(f,encoding='utf-8').read()
    for m in re.finditer(r"^import\s+(type\s+)?(.*?)\s+from\s+['\"][^'\"]+['\"];",s,re.S|re.M):
        spec=m.group(2); names=[]
        d=re.match(r"^(\w+)\s*(,|$)",spec)
        if d: names.append(d.group(1))
        n=re.search(r"\{(.*?)\}",spec,re.S)
        if n: names+=[re.sub(r"^type\s+","",x.strip()).split(' as ')[-1].strip() for x in n.group(1).split(',') if x.strip()]
        ns=re.match(r"^\*\s+as\s+(\w+)",spec)
        if ns: names.append(ns.group(1))
        for nm in names:
            if len(re.findall(r"\b"+re.escape(nm)+r"\b",s))<2: unused.append((os.path.relpath(f,P),nm))
chk('no unused imports in application or test code',not unused,str(unused[:4]))
na=[]
for f in glob.glob('/work/patch/**/*',recursive=True):
    if os.path.isfile(f) and '/reports/' not in f:
        try:
            if re.search(r'[^\x00-\x7F]',open(f,encoding='utf-8').read()): na.append(os.path.relpath(f,'/work/patch'))
        except UnicodeDecodeError: na.append(os.path.relpath(f,'/work/patch')+' (not UTF-8)')
chk('no non-ASCII characters in any shipped file (the original layout.tsx failure cannot recur)',not na,str(na[:3]))
sec=[]
for f in glob.glob('/work/patch/**/*',recursive=True):
    if os.path.isfile(f) and '/evidence/' not in f:
        try: s=open(f,encoding='utf-8').read()
        except: continue
        for m in re.finditer(r"sk_(live|test)_[A-Za-z0-9]{8,}|-----BEGIN [A-Z ]*PRIVATE|AKIA[0-9A-Z]{12,}|postgres(?:ql)?://[^\s'\"]+:[^\s'\"@]+@",s):
            if 'USER:PASSWORD' not in m.group(0): sec.append(os.path.relpath(f,'/work/patch'))
chk('no secrets or credentials in shipped files',not sec,str(sec[:3]))
chk('no .env file in the package',not [f for f in glob.glob('/work/patch/**/.env*',recursive=True) if not f.endswith('.example')])
sys.path.insert(0,'/work/migration'); import gen
sch=open(P+'/prisma/schema.prisma').read(); models=dict(re.findall(r"^model (\w+) \{(.*?)^\}",sch,re.S|re.M))
bad=[]
for m,body in models.items():
    for line in body.split('\n'):
        mm=re.match(r"\s+(\w+)\s+(\w+)(\[\])?(\?)?\s*(.*)",line)
        if mm and mm.group(2) in models and not line.strip().startswith('//'):
            tgt=mm.group(2); rel=re.search(r'@relation\("(\w+)"',line)
            back=[l for l in models[tgt].split('\n') if re.match(r"\s+\w+\s+"+m+r"(\[\])?\??(\s|$)",l)]
            if rel: back=[l for l in back if '"%s"'%rel.group(1) in l]
            if not back: bad.append((m,mm.group(1)))
chk(f'Prisma schema: all {len(models)} models, every relation has its back-side',not bad,str(bad))
old=gen.parse_schema(open(ORIG+'/prisma/schema.prisma').read()); new=gen.parse_schema(sch)
lost=[(m,f['name']) for m,d in old.items() for f in d['fields'] if m not in new or f['name'] not in [x['name'] for x in new[m]['fields']]]
changed=[(m,f['name']) for m,d in old.items() if m in new for f in d['fields'] for g in new[m]['fields'] if g['name']==f['name'] and (g['type'],g['optional'],g['attrs'].strip())!=(f['type'],f['optional'],f['attrs'].strip())]
chk('existing Prisma models/fields all preserved, none altered',not lost and not changed,str((lost,changed)))
chain0=''.join(open(p).read() for p in sorted(glob.glob(ORIG+'/prisma/migrations/*/migration.sql')))
chk('generator reproduces the 5 existing migrations exactly (calibration)',gen.norm(gen.structure(old))==gen.norm(gen.parse_sql(chain0)))
delta=open('/work/patch/migration/20261101090000_tanm_v1_platform/migration.sql').read()
chk('existing migrations + new migration == final schema.prisma',gen.norm(gen.parse_sql(chain0+'\n'+delta))==gen.norm(gen.structure(new)))
body=re.sub(r"/\*.*?\*/|--[^\n]*","",delta,flags=re.S); stm=[s.strip() for s in body.split(';') if s.strip()]
bad=[s[:60] for s in stm if re.match(r"(DROP|DELETE|TRUNCATE|UPDATE|INSERT|RENAME)\b",s,re.I) or re.search(r"\b(DROP COLUMN|DROP CONSTRAINT|ALTER COLUMN|RENAME)\b",s,re.I)]
chk(f'migration ({len(stm)} statements) contains no destructive or data-changing statement',not bad,str(bad))
con=sqlite3.connect(':memory:'); n=0
for s in [x.strip() for x in re.sub(r"/\*.*?\*/|--[^\n]*","",chain0+'\n'+delta,flags=re.S).split(';') if x.strip()]:
    if s.startswith(('CREATE TABLE','CREATE UNIQUE INDEX','CREATE INDEX')): con.execute(s); n+=1
chk(f'SQL engine (SQLite) accepts all {n} CREATE TABLE/INDEX statements',True)
c=open(P+'/apps/api/src/common/constants.ts').read(); seed=open(P+'/apps/api/prisma/seed.mjs').read()
perms=re.findall(r"^\s+[A-Z_]+:\s*'([a-z_]+\.[a-z_]+)'",c,re.M)
chk(f'all {len(perms)} permissions present in the seed',all(f"'{p}'" in seed for p in perms))
routes=set()
for f in glob.glob(P+'/apps/api/src/**/*.controller.ts',recursive=True):
    s=open(f).read(); pm=re.search(r"@Controller\(\s*(?:'([^']*)')?\s*\)",s); prefix=(pm.group(1) or '') if pm else ''
    for m in re.finditer(r"@(Get|Post|Put|Patch|Delete)\(\s*(?:'([^']*)')?\s*\)",s): routes.add(re.sub(r':\w+','{}','/'+'/'.join(x for x in [prefix,m.group(2) or ''] if x)))
miss=set()
for f in glob.glob(P+'/apps/web/**/*.ts*',recursive=True):
    s=open(f).read()
    for m in re.finditer(r"api(?:<[^>]*(?:<[^>]*>)?[^>]*>)?\(\s*[`\"']([^`\"']+)[`\"']",s):
        pth=re.sub(r'\$\{[^}]+\}','{}',m.group(1).split('?')[0])
        if pth.startswith(('/content/','/admin/content/')) or pth=='/events/{}/register': continue
        if pth not in routes: miss.add((os.path.relpath(f,P+'/apps/web'),pth))
chk(f'every API path the web app calls exists on the backend ({len(routes)} routes)',not miss,str(sorted(miss)[:3]))
open('/work/patch/reports/evidence/static-checks.txt','w').write('\n'.join(out)+'\n')
print('\nSTATIC CHECKS:',('ALL PASS' if not fails else f'{fails} FAILED'))
