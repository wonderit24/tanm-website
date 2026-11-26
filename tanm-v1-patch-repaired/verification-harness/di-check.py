import re,glob,os,sys
root=sys.argv[1]
files=glob.glob(root+'/**/*.ts',recursive=True)
files=[f for f in files if not f.endswith('.spec.ts')]
src={f:open(f,encoding='utf-8').read() for f in files}
# --- classes and their constructor deps
deps={}
for f,s in src.items():
    for m in re.finditer(r"export class (\w+)[^{]*\{",s):
        name=m.group(1); body=s[m.end():]
        c=re.search(r"constructor\s*\((.*?)\)\s*(?:\{|;)",body[:4000],re.S)
        lst=[]
        if c:
            for part in re.split(r",\s*(?=(?:@\w+\([^)]*\)\s*)*(?:private|public|protected|readonly))",c.group(1).strip()):
                part=part.strip()
                if not part: continue
                optional='@Optional()' in part
                tok=re.search(r"@Inject\((\w+)\)",part)
                t=re.search(r":\s*([\w.]+)(?:<[^>]*>)?\s*(?:\|[^,]*)?$",re.sub(r"@\w+\([^)]*\)\s*","",part).strip())
                typ=tok.group(1) if tok else (t.group(1) if t else '?')
                lst.append((typ,optional))
        deps[name]=lst
# --- modules
mods={}
for f,s in src.items():
    for m in re.finditer(r"((?:@Global\(\)\s*)?)@Module\(\{(.*?)\}\)\s*export class (\w+)",s,re.S):
        glob_,body,name=m.group(1),m.group(2),m.group(3)
        def lst(key):
            mm=re.search(key+r":\s*\[(.*?)\](?:,|\s*$)",body,re.S)
            return mm.group(1) if mm else ''
        def names(txt): return re.findall(r"\b([A-Z]\w+)\b",re.sub(r"\.\w+\([^)]*\)","",txt))
        providers=[]
        ptxt=lst('providers')
        for o in re.finditer(r"\{\s*provide:\s*(\w+)[^}]*\}",ptxt): providers.append(o.group(1))
        providers+= [n for n in names(re.sub(r"\{[^}]*\}","",ptxt))]
        imports=[]
        itxt=lst('imports')
        for n in re.findall(r"\b([A-Z]\w+Module)\b(?:\.\w+)?",itxt): imports.append(n)
        mods[name]={'global':bool(glob_.strip()),'providers':providers,'controllers':names(lst('controllers')),'exports':names(lst('exports')),'imports':imports,'file':f,'text':s}
BUILTIN_MODULE_EXPORTS={'ConfigModule':['ConfigService'],'JwtModule':['JwtService']}
BUILTIN_GLOBAL=['ConfigService','Reflector']   # ConfigModule.forRoot({isGlobal:true}); Reflector is always available
glob_exports=set(BUILTIN_GLOBAL)
for n,m in mods.items():
    if m['global']: glob_exports|=set(m['exports'])
def available(mn):
    m=mods[mn]; av=set(m['providers'])|glob_exports
    for im in m['imports']:
        if im in mods: av|=set(mods[im]['exports'])
        av|=set(BUILTIN_MODULE_EXPORTS.get(im,[]))
    return av
problems=[]; checked=0
guards_in=lambda text: set(re.findall(r"@UseGuards\(([^)]*)\)",text))
for mn,m in mods.items():
    av=available(mn)
    # consumers: providers + controllers
    consumers=set(m['providers'])|set(m['controllers'])
    # guards used by this module's controllers
    for c in m['controllers']:
        for f,s in src.items():
            if re.search(r"export class "+c+r"\b",s):
                for g in guards_in(s):
                    for gn in re.findall(r"\b([A-Z]\w+Guard)\b",g): consumers.add(gn)
    for c in sorted(consumers):
        if c not in deps: continue
        for typ,opt in deps[c]:
            checked+=1
            if opt: continue
            if typ in ('?',) or typ not in deps and typ not in av and typ[0].islower(): continue
            if typ not in av: problems.append(f"{mn}: {c} needs {typ}, which is not available in this module")
# AppModule APP_GUARD
print(f"modules: {len(mods)} ({sum(m['global'] for m in mods.values())} global); constructor dependencies checked: {checked}")
print("modules:",', '.join(sorted(mods)))
print("DEPENDENCY INJECTION PROBLEMS:",problems or "none")
# modules imported by AppModule vs modules that exist
app=mods.get('AppModule'); 
unimported=[n for n in mods if n!='AppModule' and n not in app['imports']]
print("modules defined but not imported by AppModule (their controllers would be unreachable):",unimported or "none")
# every controller class is registered in some module
allctl=[]
for f,s in src.items():
    for m in re.finditer(r"@Controller\([^)]*\)\s*(?:@\w+\([^)]*\)\s*)*export class (\w+)",s): allctl.append(m.group(1))
reg={c for m in mods.values() for c in m['controllers']}|{'AppController'}
print("controllers not registered in any module:",[c for c in allctl if c not in reg] or "none")
