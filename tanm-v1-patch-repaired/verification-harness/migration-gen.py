"""Deterministic Prisma-schema -> PostgreSQL migration generator (REVIEW-ONLY; follows Prisma's naming/type conventions).
Also parses existing migration SQL into an 'effective structure' so generator output can be validated."""
import re, sys, json

SCALAR={'String':'TEXT','Int':'INTEGER','Boolean':'BOOLEAN','DateTime':'TIMESTAMP(3)','Json':'JSONB','Decimal':'DECIMAL(65,30)','BigInt':'BIGINT','Float':'DOUBLE PRECISION'}

def parse_schema(text):
    text=re.sub(r"//[^\n]*","",text)
    models={}
    for name,body in re.findall(r"^model (\w+) \{(.*?)^\}",text,re.S|re.M):
        m={'fields':[], 'pk':None,'uniques':[],'indexes':[]}
        for line in body.split('\n'):
            line=line.strip()
            if not line: continue
            if line.startswith('@@id'):
                m['pk']=re.findall(r"\w+",re.search(r"\[(.*?)\]",line).group(1))
            elif line.startswith('@@unique'):
                m['uniques'].append(re.findall(r"\w+",re.search(r"\[(.*?)\]",line).group(1)))
            elif line.startswith('@@index'):
                m['indexes'].append(re.findall(r"\w+",re.search(r"\[(.*?)\]",line).group(1)))
            elif line.startswith('@@'): pass
            else:
                mm=re.match(r"(\w+)\s+(\w+)(\[\])?(\?)?\s*(.*)",line)
                if not mm: continue
                fname,ftype,lst,opt,attrs=mm.groups()
                m['fields'].append({'name':fname,'type':ftype,'list':bool(lst),'optional':bool(opt),'attrs':attrs})
        models[name]=m
    return models

def col_type(f):
    a=f['attrs']; dm=re.search(r"@db\.Decimal\((\d+),\s*(\d+)\)",a)
    if f['type']=='Decimal': return f"DECIMAL({dm.group(1)},{dm.group(2)})" if dm else 'DECIMAL(65,30)'
    return SCALAR[f['type']]

def default_sql(f):
    a=f['attrs']
    if '@updatedAt' in a: return None
    m=re.search(r"@default\((.*?)\)(?:\s|@|$)",a)
    if not m: return None
    v=m.group(1).strip()
    if v=='now()': return 'CURRENT_TIMESTAMP'
    if v in ('cuid()','uuid()','autoincrement()'): return None
    if v.startswith('"'): return "'"+v.strip('"').replace("'","''")+"'"
    return v

def structure(models):
    """Effective structure: tables{cols{name:(type,notnull,default)}, pk}, indexes{name:(table,unique,cols)}, fks{name:(table,cols,reftable,refcols,ondelete)}"""
    names=set(models); tables={}; indexes={}; fks={}
    for mn,m in models.items():
        cols={}; scalars=[f for f in m['fields'] if f['type'] in SCALAR or '@db.' in f['attrs']]
        for f in scalars:
            if f['list']: continue
            cols[f['name']]=(col_type(f), not f['optional'], default_sql(f))
        pk=m['pk'] or [f['name'] for f in scalars if '@id' in f['attrs']]
        tables[mn]={'cols':cols,'pk':pk}
        for f in scalars:
            if re.search(r"@unique\b",f['attrs']): indexes[f"{mn}_{f['name']}_key"]=(mn,True,[f['name']])
        for u in m['uniques']: indexes[f"{mn}_{'_'.join(u)}_key"]=(mn,True,u)
        for i in m['indexes']: indexes[f"{mn}_{'_'.join(i)}_idx"]=(mn,False,i)
        for f in m['fields']:
            r=re.search(r"@relation\((?:\"\w+\",\s*)?fields:\s*\[(.*?)\],\s*references:\s*\[(.*?)\](?:,\s*onDelete:\s*(\w+))?",f['attrs'])
            if r:
                lc=re.findall(r"\w+",r.group(1)); rc=re.findall(r"\w+",r.group(2))
                od=r.group(3) or ('SetNull' if f['optional'] else 'Restrict')
                fks[f"{mn}_{'_'.join(lc)}_fkey"]=(mn,lc,f['type'],rc,{'Restrict':'RESTRICT','Cascade':'CASCADE','SetNull':'SET NULL'}[od])
    return {'tables':tables,'indexes':indexes,'fks':fks}

def parse_sql(sql):
    """Parse the subset of SQL Prisma emits into an effective structure."""
    sql=re.sub(r"/\*.*?\*/","",sql,flags=re.S); sql=re.sub(r"--[^\n]*","",sql)
    tables={}; indexes={}; fks={}
    for stmt in [s.strip() for s in sql.split(';') if s.strip()]:
        m=re.match(r'CREATE TABLE "(\w+)" \((.*)\)$',stmt,re.S)
        if m:
            cols={}; pk=None
            for part in re.split(r",\s*\n",m.group(2).strip()):
                part=part.strip()
                if part.startswith('CONSTRAINT'):
                    pk=re.findall(r'"(\w+)"',re.search(r"PRIMARY KEY \((.*?)\)",part).group(1))
                    continue
                cm=re.match(r'"(\w+)" ([A-Z]+(?:\(\d+(?:,\d+)?\))?)( NOT NULL)?(?: DEFAULT (.+))?$',part)
                cols[cm.group(1)]=(cm.group(2),bool(cm.group(3)),cm.group(4))
            tables[m.group(1)]={'cols':cols,'pk':pk}; continue
        m=re.match(r'ALTER TABLE "(\w+)" ADD COLUMN\s+(.*)$',stmt,re.S)
        if m:
            for part in re.split(r",\s*\nADD COLUMN\s+",m.group(2)):
                cm=re.match(r'"(\w+)" ([A-Z]+(?:\(\d+(?:,\d+)?\))?)( NOT NULL)?(?: DEFAULT (.+))?$',part.strip())
                tables[m.group(1)]['cols'][cm.group(1)]=(cm.group(2),bool(cm.group(3)),cm.group(4))
            continue
        m=re.match(r'CREATE (UNIQUE )?INDEX "(\w+)" ON "(\w+)"\((.*)\)$',stmt)
        if m: indexes[m.group(2)]=(m.group(3),bool(m.group(1)),re.findall(r'"(\w+)"',m.group(4))); continue
        m=re.match(r'ALTER TABLE "(\w+)" ADD CONSTRAINT "(\w+)" FOREIGN KEY \((.*?)\) REFERENCES "(\w+)"\((.*?)\) ON DELETE ([A-Z ]+?) ON UPDATE CASCADE$',stmt)
        if m: fks[m.group(2)]=(m.group(1),re.findall(r'"(\w+)"',m.group(3)),m.group(4),re.findall(r'"(\w+)"',m.group(5)),m.group(6)); continue
        if stmt.startswith('ALTER TABLE') and 'CHECK' in stmt: continue
        raise SystemExit("UNPARSED STATEMENT: "+stmt[:120])
    return {'tables':tables,'indexes':indexes,'fks':fks}

def norm(s):
    return json.loads(json.dumps(s,sort_keys=True))

def fmt_col(n,t,nn,d):
    return f'"{n}" {t}'+(' NOT NULL' if nn else '')+(f' DEFAULT {d}' if d is not None else '')

def delta_sql(old,new):
    out=[]
    # new tables
    for t,info in new['tables'].items():
        if t in old['tables']: continue
        cols=[ '    '+fmt_col(n,*c) for n,c in info['cols'].items()]
        pk=', '.join(f'"{c}"' for c in info['pk'])
        out.append(f'-- CreateTable\nCREATE TABLE "{t}" (\n'+',\n'.join(cols)+f',\n\n    CONSTRAINT "{t}_pkey" PRIMARY KEY ({pk})\n);\n')
    # new columns on existing tables
    for t,info in new['tables'].items():
        if t not in old['tables']: continue
        add=[(n,c) for n,c in info['cols'].items() if n not in old['tables'][t]['cols']]
        for n,c in add:
            if c[1] and c[2] is None: raise SystemExit(f"UNSAFE: required column without default added to existing table {t}.{n}")
        if add:
            out.append(f'-- AlterTable\nALTER TABLE "{t}" '+',\n'.join(('ADD COLUMN     ' if i==0 else 'ADD COLUMN ')+fmt_col(n,*c) for i,(n,c) in enumerate(add))+';\n')
        for n in old['tables'][t]['cols']:
            if n not in info['cols']: raise SystemExit(f"DESTRUCTIVE: column removed {t}.{n}")
    for t in old['tables']:
        if t not in new['tables']: raise SystemExit(f"DESTRUCTIVE: table removed {t}")
    uniq=[(n,i) for n,i in new['indexes'].items() if n not in old['indexes'] and i[1]]
    plain=[(n,i) for n,i in new['indexes'].items() if n not in old['indexes'] and not i[1]]
    for n,(t,u,cols) in uniq+plain:
        out.append(f'-- CreateIndex\nCREATE {"UNIQUE " if u else ""}INDEX "{n}" ON "{t}"('+', '.join(f'"{c}"' for c in cols)+');\n')
    for n in old['indexes']:
        if n not in new['indexes']: raise SystemExit(f"DESTRUCTIVE: index removed {n}")
    for n,(t,lc,rt,rc,od) in new['fks'].items():
        if n in old['fks']: continue
        out.append(f'-- AddForeignKey\nALTER TABLE "{t}" ADD CONSTRAINT "{n}" FOREIGN KEY ('+', '.join(f'"{c}"' for c in lc)+f') REFERENCES "{rt}"('+', '.join(f'"{c}"' for c in rc)+f') ON DELETE {od} ON UPDATE CASCADE;\n')
    return '\n'.join(out)

if __name__=='__main__':
    cmd=sys.argv[1]
    if cmd=='calibrate':
        orig=structure(parse_schema(open(sys.argv[2]).read()))
        import glob
        sql=''.join(open(p).read() for p in sorted(glob.glob(sys.argv[3]+'/*/migration.sql')))
        mig=parse_sql(sql)
        a,b=norm(orig),norm(mig)
        diffs=[]
        for k in ('tables','indexes','fks'):
            for n in sorted(set(a[k])|set(b[k])):
                if a[k].get(n)!=b[k].get(n): diffs.append((k,n,a[k].get(n),b[k].get(n)))
        print(f"tables: schema={len(a['tables'])} migrations={len(b['tables'])} | indexes: {len(a['indexes'])}/{len(b['indexes'])} | fks: {len(a['fks'])}/{len(b['fks'])}")
        print("DIFFERENCES between generator-from-schema and your real migrations:",diffs or "NONE")
    elif cmd=='delta':
        old=structure(parse_schema(open(sys.argv[2]).read())); new=structure(parse_schema(open(sys.argv[3]).read()))
        sys.stdout.write(delta_sql(old,new))
