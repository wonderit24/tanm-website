import re,glob,sys
root=sys.argv[1]
rows=[]
INHANDLER={ # permission checks done inside the service/handler rather than by decorator (reviewed by hand, covered by tests)
 'ContentController': 'per content type: ContentService.assertCan(manage/publish permission of that type)',
 'NotificationsController.broadcast':'communications.manage, or partnership.manage_partners for audience=PARTNERS',
 'NotificationsController.retryEmails':'communications.manage',
 'UploadsController.staffUpload':'any of content/events/campaigns/communications manage',
 'ReportsController.dashboard':'any admin permission; sections filtered per permission',
}
for f in sorted(glob.glob(root+'/**/*.controller.ts',recursive=True)):
    s=open(f,encoding='utf-8').read()
    for cm in re.finditer(r"((?:@\w+(?:\([^)]*\))?\s*)*)export class (\w+)",s):
        decos,cls=cm.group(1),cm.group(2)
        pm=re.search(r"@Controller\(\s*(?:'([^']*)')?\s*\)",decos)
        if not pm: continue
        prefix=pm.group(1) or ''
        cguards=re.findall(r"@UseGuards\(([^)]*)\)",decos)
        body=s[cm.end():]
        end=re.search(r"\n\}\n",body); body=body[:end.start()] if end else body
        pending=[]
        for line in body.split('\n'):
            t=line.strip()
            if t.startswith('@'):
                pending.append(t); continue
            mm=re.match(r"(?:async\s+)?(\w+)\(",t)
            if mm and pending and any(re.match(r"@(Get|Post|Put|Patch|Delete)\(",p) for p in pending):
                dec=' '.join(pending)
                route=re.search(r"@(Get|Post|Put|Patch|Delete)\(\s*(?:'([^']*)')?",dec)
                path='/'+'/'.join(x for x in [prefix,route.group(2) or ''] if x)
                guards=' '.join(cguards+re.findall(r"@UseGuards\(([^)]*)\)",dec))
                auth='NONE (public)'
                if 'OptionalJwtAuthGuard' in guards: auth='optional JWT'
                elif 'JwtAuthGuard' in guards: auth='JWT required'
                perm=re.findall(r"@RequirePermissions\(([^)]*)\)",dec)
                perm=perm[0].replace('PERMISSIONS.','').replace("'",'') if perm else ''
                if 'PermissionsGuard' in guards and not perm: perm='?? MISSING'
                rl=re.search(r"@RateLimit\((\d+),\s*(\d+)\)",dec)
                note=INHANDLER.get(f"{cls}.{mm.group(1)}") or INHANDLER.get(cls) or ''
                if cls=='PaystackWebhook': pass
                if path=='/payments/webhooks/paystack': note='HMAC-SHA512 signature over the raw body'
                rows.append((route.group(1).upper(),path,auth,perm,f"{rl.group(1)}/{rl.group(2)}s" if rl else 'global 300/60s',note,f"{cls}.{mm.group(1)}"))
                pending=[]
            elif t and not t.startswith(('//','*','/*')): pending=[] if not t.startswith('@') else pending
rows.sort(key=lambda r:(r[1],r[0]))
md=["# Route authorization inventory (generated from the source by `route-inventory.py`)","",f"{len(rows)} HTTP routes. Columns: method, path, authentication, required permission (checked by `PermissionsGuard` on the server), rate limit, notes.","","| Method | Path | Authentication | Permission | Rate limit | Notes |","|---|---|---|---|---|---|"]
for m,p,a,pe,rl,n,h in rows: md.append(f"| {m} | `{p}` | {a} | {pe or '-'} | {rl} | {n or ''} |")
pub=[r for r in rows if r[2].startswith('NONE')]; opt=[r for r in rows if r[2]=='optional JWT']
adm=[r for r in rows if '/admin' in r[1] or r[1].startswith('/admin')]
unprot=[r for r in adm if r[2].startswith('NONE')]
bad=[r for r in rows if r[3]=='?? MISSING']
md+=["","## Review summary","",f"- Routes under `/admin` with NO authentication: **{len(unprot)}** {[r[1] for r in unprot] or ''}",f"- Routes that use `PermissionsGuard` but declare no permission: **{len(bad)}**",f"- Public (unauthenticated) routes: **{len(pub)}**; optional-JWT routes: **{len(opt)}**","","### Public routes (each reviewed)","| Method | Path | Why it is public | Rate limit |","|---|---|---|---|"]
WHY={'/auth/register':'account creation','/auth/login':'sign-in','/auth/refresh':'cookie-authenticated; Origin-checked','/auth/logout':'clears own cookie','/auth/forgot-password':'enumeration-safe','/auth/reset-password':'single-use hashed token','/giving/intents':'guest giving allowed (Blueprint)','/giving/verify/:reference':'return page; asks provider server-side; unguessable reference','/payments/webhooks/paystack':'provider callback; signature-verified','/contact':'contact form; honeypot','/search':'public content only','/site/home':'public content','/site/settings/:key':'allow-listed keys only','/content/:entity':'published/public content only','/content/:entity/:key':'published/public content only','/assets/:id':'PUBLIC assets open; PRIVATE need ownership/staff','/resources/:slug/file':'access level enforced in handler','/':'health/hello'}
for m,p,a,pe,rl,n,h in pub+opt: md.append(f"| {m} | `{p}` | {WHY.get(p,'-')} ({a}) | {rl} |")
open(sys.argv[2],'w').write('\n'.join(md)+'\n')
print(f"routes: {len(rows)} | public: {len(pub)} | optional-JWT: {len(opt)} | /admin without auth: {len(unprot)} | PermissionsGuard without permission: {len(bad)}")
for r in pub: print("  public:",r[0],r[1])
