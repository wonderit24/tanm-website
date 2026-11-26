import subprocess, shutil, os, re, sys
SRC='/work/run/patched'; SCR='/work/run/mutant'
api='apps/api/src/'
M=[
 ("M01 webhook: duplicate key returns success without checking it was processed (reviewer blocker 1)", api+"giving/giving.service.ts",
  "if ((error as { code?: string }).code !== 'P2002') throw error; // P2002 = we already stored this delivery",
  "if ((error as { code?: string }).code === 'P2002') return { received: true, duplicate: true }; throw error;"),
 ("M02 webhook: event marked PROCESSED before its business transaction", api+"giving/giving.service.ts",
  "const outcome = await this.processWebhookEvent(event, reference);",
  "await this.prisma.paymentWebhookEvent.update({ where: { eventKey }, data: { status: 'PROCESSED' } }); const outcome = await this.processWebhookEvent(event, reference);"),
 ("M03 settlement claim has no status guard (double settlement possible)", api+"giving/giving.service.ts",
  "where: { id: tx.id, status: { in: SETTLEABLE } },\n        data: {\n          status: 'SUCCESS'",
  "where: { id: tx.id },\n        data: {\n          status: 'SUCCESS'"),
 ("M04 mandatory audit failure swallowed (financial change survives)", api+"audit/audit.service.ts",
  "await db.auditLog.create({ data: toAuditData(entry) });\n  }\n\n  /**\n   * Best-effort",
  "try { await db.auditLog.create({ data: toAuditData(entry) }); } catch { /* swallowed */ }\n  }\n\n  /**\n   * Best-effort"),
 ("M05 currency not checked", api+"giving/giving.rules.ts","return sameAmount && sameCurrency ? 'SUCCESS' : 'MISMATCH';","return sameAmount ? 'SUCCESS' : 'MISMATCH';"),
 ("M06 amount not checked", api+"giving/giving.rules.ts","return sameAmount && sameCurrency ? 'SUCCESS' : 'MISMATCH';","return 'SUCCESS';"),
 ("M07 officer may approve their own application", api+"partnership/partnership.service.ts","if (application.applicantId === reviewerId) {","if (false) {"),
 ("M08 finance may verify their own gift", api+"giving/giving.rules.ts","if (record.submittedById === reviewerId || record.donorUserId === reviewerId) {","if (false) {"),
 ("M09 restricted resources leak into public lists/search", api+"cms/content.service.ts","{ ...cfg.publicWhere, access: { in: await this.accessLevels(viewer) } }","cfg.publicWhere"),
 ("M10 audit writes plain null to JSON columns (Prisma runtime error)", api+"audit/audit.service.ts","(v === undefined || v === null ? undefined : (sanitizeForAudit(v) as never))","(v === undefined || v === null ? (null as never) : (sanitizeForAudit(v) as never))"),
 ("M11 finance verify route loses its permission requirement", api+"giving/giving.controller.ts","  @RequirePermissions(PERMISSIONS.FINANCE_VERIFY_GIVING)\n",""),
 ("M12 a failed payment can never be settled later (money taken, no record)", api+"giving/giving.service.ts","export const SETTLEABLE = ['PENDING', 'FAILED'];","export const SETTLEABLE = ['PENDING'];"),
 ("M13 offline giving open to non-partners", api+"giving/giving.service.ts","if (!partner || partner.status !== 'ACTIVE') {","if (false as boolean) {"),
 ("M14 corrections without a reason", api+"giving/giving.service.ts","if (!dto.reason?.trim()) throw new BadRequestException('A reason is required');",""),
 ("M15 provider-confirmed amounts editable", api+"giving/giving.service.ts","if (wantsFinancialChange && record.source === 'ELECTRONIC') {","if (false) {"),
 ("M16 webhook signature not enforced", api+"giving/giving.service.ts","if (!rawBody || !this.provider.verifyWebhookSignature(rawBody, signature)) {","if (!rawBody) {"),
 ("M17 consent not enforced before publication", api+"common/workflow.ts","if ((item.involvesMinors || alwaysRequireConsent) && !item.consentConfirmed) {","if (false) {"),
 ("M18 partnership audit entry written outside the transaction (best-effort)", api+"partnership/partnership.service.ts","await this.audit.recordTx(tx, {\n          actorId: reviewerId,","await this.audit.record({\n          actorId: reviewerId,"),
 ("M19 role change not atomic with audit (audit after, best-effort)", api+"users/users.service.ts","await this.audit.recordTx(db, {\n        actorId, action: 'user.roles_changed'","await this.audit.record({\n        actorId, action: 'user.roles_changed'"),
 ("M20 only-publisher rule dropped (editors can publish)", api+"cms/content.service.ts","if (needsPublishRight) await this.assertCan(actorId, cfg.publishPermission ?? cfg.managePermission);","if (needsPublishRight) { /* skipped */ }"),
 ("M21 permission guard accepts any one permission instead of all", api+"auth/permissions.guard.ts","requiredPermissions.every(","requiredPermissions.some("),
 ("M22 capacity not enforced", api+"events/events.service.ts","if (capacity !== null && activeCount >= capacity) throw new ConflictException('This event is full');",""),
 ("M23 receipt number reused (counter not incremented)", api+"giving/giving.service.ts","update: { value: { increment: 1 } },","update: {},"),
]
def run(specs):
    r=subprocess.run(['tsx','/work/harness/run-specs.mjs',SCR]+specs,cwd=SCR+'/apps/api',capture_output=True,text=True,timeout=300)
    m=re.search(r'RESULT: (\d+) passed, (\d+) failed',r.stdout)
    return (int(m.group(1)),int(m.group(2))) if m else (0,999), r.stdout
specs=sorted(os.path.relpath(os.path.join(r,f),SRC+'/apps/api') for r,_,fs in os.walk(SRC+'/apps/api') for f in fs if f.endswith('.spec.ts') and 'node_modules' not in r and 'app.controller' not in f)
killed=0; survived=[]
for name,file,old,new in M:
    shutil.rmtree(SCR,ignore_errors=True); shutil.copytree(SRC,SCR,symlinks=True)
    p=os.path.join(SCR,file); s=open(p).read()
    if old not in s: print("SKIP (pattern not found):",name); survived.append(name+" [PATTERN NOT FOUND]"); continue
    open(p,'w').write(s.replace(old,new,1))
    (ok,bad),out=run(specs)
    first=[l.strip() for l in out.splitlines() if l.strip().startswith('FAIL ') or 'LOAD ERROR' in l][:1]
    if bad>0: killed+=1; print(f"KILLED   {name}  ({bad} failing; e.g. {first[0][:110] if first else ''})")
    else: survived.append(name); print(f"SURVIVED {name}")
print(f"\nMUTATION SCORE: {killed}/{len(M)} killed"); 
if survived: print("SURVIVORS:"); [print(" -",s) for s in survived]
