/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * In-memory test double for the Prisma client, used by the service and journey tests.
 *
 * What it DOES emulate (because the TANM rules depend on it):
 *  - unique constraints (throws an error with code "P2002", like Prisma);
 *  - atomic updateMany compare-and-set (the basis of the idempotency claims);
 *  - interactive transactions: all writes inside $transaction(fn) are undone if fn throws;
 *  - interactive transactions are serialised (models a database row-lock wait for the single-row claims used here);
 *  - Prisma's rule that a JSON column may not be set to plain null (it requires Prisma.JsonNull / omission).
 *
 * What it does NOT emulate: real PostgreSQL isolation levels, foreign keys, indexes, query planning,
 * array-form $transaction atomicity. Passing tests here prove the business logic, NOT the database.
 */
type Row = Record<string, any>;
interface Rel { model: string; local: string; foreign: string; many?: boolean }

const UNIQUES: Record<string, string[][]> = {
  user: [['id'], ['email']], partnershipApplication: [['id']], partner: [['id'], ['userId'], ['applicationId']],
  role: [['id'], ['name']], permission: [['id'], ['key']], userRole: [['userId', 'roleId']], rolePermission: [['roleId', 'permissionId']],
  refreshToken: [['id'], ['tokenHash']], passwordResetToken: [['id'], ['tokenHash']],
  givingIntent: [['id'], ['reference']], paymentTransaction: [['id'], ['providerReference']],
  paymentWebhookEvent: [['id'], ['eventKey']], givingRecord: [['id'], ['transactionId']],
  receipt: [['id'], ['number'], ['givingRecordId']], counter: [['key']], auditLog: [['id']], notification: [['id']],
  mediaAsset: [['id'], ['storageKey']], ministry: [['id'], ['slug']], event: [['id'], ['slug']], campaign: [['id'], ['slug']],
  series: [['id'], ['slug']], eventRegistration: [['id'], ['eventId', 'userId']], page: [['id'], ['slug']],
  announcement: [['id']], resource: [['id'], ['slug']], partnershipCommitment: [['id']], siteSetting: [['key']],
  contactMessage: [['id']], mediaItem: [['id'], ['slug']], testimony: [['id'], ['slug']], faq: [['id']],
  leadershipMember: [['id']], contentSection: [['id'], ['pageKey', 'key']],
};
const JSON_COLUMNS: Record<string, string[]> = {
  auditLog: ['previousState', 'newState', 'metadata'], paymentWebhookEvent: ['payload'], siteSetting: ['value'], contentSection: ['data'],
};
const DEFAULTS: Record<string, Row> = {
  user: { isActive: true }, partnershipApplication: { status: 'SUBMITTED' }, partner: { status: 'ACTIVE' },
  givingIntent: { status: 'CREATED', currency: 'NGN' }, paymentTransaction: { status: 'PENDING', currency: 'NGN' },
  paymentWebhookEvent: { status: 'RECEIVED', attempts: 0 }, givingRecord: { status: 'PENDING_VERIFICATION', currency: 'NGN' },
  counter: { value: 0 }, notification: { emailStatus: 'NONE' }, event: { status: 'DRAFT', registrationEnabled: false },
  eventRegistration: { status: 'REGISTERED' }, announcement: { status: 'DRAFT', isImportant: false }, page: { status: 'DRAFT' },
  resource: { status: 'DRAFT', access: 'PUBLIC' }, mediaItem: { status: 'DRAFT' }, testimony: { status: 'DRAFT' },
  campaign: { status: 'DRAFT' }, series: { status: 'DRAFT' }, ministry: { isActive: true, sortOrder: 0 },
  partnershipCommitment: { isActive: true, currency: 'NGN' }, mediaAsset: { visibility: 'PUBLIC' }, contactMessage: { status: 'NEW' },
  siteSetting: {}, refreshToken: {}, passwordResetToken: {},
};
const REL: Record<string, Record<string, Rel>> = {
  paymentTransaction: { intent: { model: 'givingIntent', local: 'intentId', foreign: 'id' }, givingRecord: { model: 'givingRecord', local: 'id', foreign: 'transactionId' } },
  givingRecord: {
    receipt: { model: 'receipt', local: 'id', foreign: 'givingRecordId' }, donor: { model: 'user', local: 'donorUserId', foreign: 'id' },
    transaction: { model: 'paymentTransaction', local: 'transactionId', foreign: 'id' },
  },
  notification: { user: { model: 'user', local: 'userId', foreign: 'id' } },
  user: { partner: { model: 'partner', local: 'id', foreign: 'userId' }, userRoles: { model: 'userRole', local: 'id', foreign: 'userId', many: true } },
  partner: { user: { model: 'user', local: 'userId', foreign: 'id' }, commitments: { model: 'partnershipCommitment', local: 'id', foreign: 'partnerId', many: true } },
  userRole: { role: { model: 'role', local: 'roleId', foreign: 'id' } },
  role: { permissions: { model: 'rolePermission', local: 'id', foreign: 'roleId', many: true } },
  rolePermission: { permission: { model: 'permission', local: 'permissionId', foreign: 'id' } },
  eventRegistration: { user: { model: 'user', local: 'userId', foreign: 'id' }, event: { model: 'event', local: 'eventId', foreign: 'id' } },
  refreshToken: { user: { model: 'user', local: 'userId', foreign: 'id' } },
  auditLog: { actor: { model: 'user', local: 'actorId', foreign: 'id' } },
  partnershipApplication: { applicant: { model: 'user', local: 'applicantId', foreign: 'id' }, partner: { model: 'partner', local: 'id', foreign: 'applicationId' } },
};

export class FakePrismaError extends Error {
  constructor(public code: string, message: string) { super(message); this.name = 'PrismaClientKnownRequestError'; }
}

const asNum = (v: any) => (v !== null && typeof v === 'object' && typeof v.toString === 'function' && !(v instanceof Date) ? Number(v.toString()) : v);
const same = (a: any, b: any) => {
  if (a instanceof Date || b instanceof Date) return a instanceof Date && b instanceof Date && a.getTime() === b.getTime();
  return asNum(a) === asNum(b);
};
const cmp = (a: any, b: any) => (a instanceof Date ? a.getTime() - b.getTime() : asNum(a) - asNum(b));

export class FakePrisma {
  /** Model delegates (db.user, db.givingRecord, ...) are attached dynamically in the constructor. */
  [model: string]: any;
  tables: Record<string, Row[]> = {};
  private seq = 0;
  private clock = Date.UTC(2026, 9, 1);
  private txQueue: Promise<unknown> = Promise.resolve();
  /** Test hook: make the next write to `model` fail (e.g. {model:'auditLog'}). */
  failNext: { model: string; error: Error } | null = null;
  /** Counts of committed interactive transactions and rolled-back ones (for assertions). */
  stats = { committed: 0, rolledBack: 0 };

  constructor() {
    for (const m of Object.keys(UNIQUES)) this.tables[m] = [];
    for (const m of Object.keys(UNIQUES)) (this as any)[m] = this.delegate(m);
  }

  now() { this.clock += 1; return new Date(this.clock); }
  private id() { this.seq += 1; return `id_${String(this.seq).padStart(5, '0')}`; }

  // -------- transactions
  $transaction = async (arg: any): Promise<any> => {
    if (Array.isArray(arg)) return Promise.all(arg); // array form: NOT atomic in this double (documented)
    const run = async () => {
      const undo: (() => void)[] = [];
      const tx: any = {};
      for (const m of Object.keys(UNIQUES)) tx[m] = this.delegate(m, undo);
      try {
        const out = await arg(tx);
        this.stats.committed += 1;
        return out;
      } catch (e) {
        for (const u of undo.reverse()) u();
        this.stats.rolledBack += 1;
        throw e;
      }
    };
    const next = this.txQueue.then(run, run);
    this.txQueue = next.catch(() => undefined);
    return next;
  };

  // -------- delegate
  private delegate(model: string, undo?: (() => void)[]) {
    const t = () => this.tables[model];
    const record = (fn: () => void) => undo?.push(fn);
    const checkFail = () => {
      if (this.failNext && this.failNext.model === model) { const e = this.failNext.error; this.failNext = null; throw e; }
    };
    const checkJson = (data: Row) => {
      for (const c of JSON_COLUMNS[model] ?? []) {
        if (data[c] === null) throw new FakePrismaError('VALIDATION', `Invalid value for JSON column ${model}.${c}: null is not allowed (use Prisma.JsonNull or omit the field)`);
      }
    };
    const checkUnique = (row: Row, ignore?: Row) => {
      for (const cols of UNIQUES[model]) {
        if (cols.some((c) => row[c] === null || row[c] === undefined)) continue;
        const clash = t().find((r) => r !== ignore && cols.every((c) => same(r[c], row[c])));
        if (clash) throw new FakePrismaError('P2002', `Unique constraint failed on ${model}(${cols.join(',')})`);
      }
    };
    const applyData = (row: Row, data: Row) => {
      for (const [k, v] of Object.entries(data)) {
        if (v !== null && typeof v === 'object' && !(v instanceof Date) && !Array.isArray(v) && ('increment' in v)) row[k] = (row[k] ?? 0) + (v as any).increment;
        else if (v !== undefined) row[k] = v;
      }
    };
    const flatten = (where: Row = {}): Row => {
      const w: Row = {};
      for (const [k, v] of Object.entries(where)) {
        if (k.includes('_') && v && typeof v === 'object' && !(v instanceof Date) && !['AND', 'OR', 'NOT'].includes(k) && UNIQUES[model].some((c) => c.join('_') === k)) Object.assign(w, v);
        else w[k] = v;
      }
      return w;
    };
    const match = (row: Row, where: Row = {}): boolean => {
      for (const [k0, cond] of Object.entries(flatten(where))) {
        if (cond === undefined) continue;
        if (k0 === 'AND') { if (!(Array.isArray(cond) ? cond : [cond]).every((c: Row) => match(row, c))) return false; continue; }
        if (k0 === 'OR') { if (!(cond as Row[]).some((c) => match(row, c))) return false; continue; }
        if (k0 === 'NOT') { if ((Array.isArray(cond) ? cond : [cond]).some((c: Row) => match(row, c))) return false; continue; }
        const rel = REL[model]?.[k0];
        if (rel) {
          const related = this.tables[rel.model].filter((r) => same(r[rel.foreign], row[rel.local]));
          const sub = (cond as Row).is ?? (cond as Row).some ?? cond;
          if (!related.some((r) => this.matchModel(rel.model, r, sub))) return false;
          continue;
        }
        const v = row[k0];
        if (cond === null) { if (v !== null && v !== undefined) return false; continue; }
        if (cond instanceof Date || typeof cond !== 'object') { if (!same(v, cond)) return false; continue; }
        const c = cond as Row;
        if ('equals' in c && !same(v, c.equals)) return false;
        if ('in' in c && !(c.in as any[]).some((x) => same(v, x))) return false;
        if ('notIn' in c && (c.notIn as any[]).some((x) => same(v, x))) return false;
        if ('not' in c && (c.not === null ? (v === null || v === undefined) : same(v, c.not))) return false;
        if ('lt' in c && !(v !== null && v !== undefined && cmp(v, c.lt) < 0)) return false;
        if ('lte' in c && !(v !== null && v !== undefined && cmp(v, c.lte) <= 0)) return false;
        if ('gt' in c && !(v !== null && v !== undefined && cmp(v, c.gt) > 0)) return false;
        if ('gte' in c && !(v !== null && v !== undefined && cmp(v, c.gte) >= 0)) return false;
        if ('contains' in c) { const a = String(v ?? ''), b = String(c.contains); if (!(c.mode === 'insensitive' ? a.toLowerCase().includes(b.toLowerCase()) : a.includes(b))) return false; }
      }
      return true;
    };
    (this as any)[`__match_${model}`] = match;
    const shape = (row: Row | undefined, args: Row = {}): any => {
      if (!row) return row ?? null;
      const { select, include } = args;
      const rels = REL[model] ?? {};
      const resolve = (name: string, sub: any) => {
        const rel = rels[name];
        if (!rel) return undefined;
        const found = this.tables[rel.model].filter((r) => same(r[rel.foreign], row[rel.local]));
        const sh = (r: Row) => this.shapeModel(rel.model, r, sub === true ? {} : sub);
        return rel.many ? found.map(sh) : found[0] ? sh(found[0]) : null;
      };
      if (select) {
        const out: Row = {};
        for (const [k, v] of Object.entries(select)) {
          if (!v) continue;
          if (rels[k]) out[k] = resolve(k, v);
          else if (k === '_count') out[k] = 0;
          else out[k] = row[k];
        }
        return out;
      }
      const out: Row = { ...row };
      if (include) for (const [k, v] of Object.entries(include)) if (v) out[k] = resolve(k, v);
      return out;
    };
    (this as any)[`__shape_${model}`] = shape;
    const order = (rows: Row[], orderBy: any) => {
      const specs: Row[] = Array.isArray(orderBy) ? orderBy : orderBy ? [orderBy] : [];
      return [...rows].sort((a, b) => {
        for (const s of specs) for (const [k, dir] of Object.entries(s)) {
          const av = (a as any)[k], bv = (b as any)[k];
          if (typeof dir !== 'string') continue;
          const d = av == null || bv == null ? (av == null ? -1 : 1) * (bv == null && av == null ? 0 : 1) : cmp(av, bv);
          if (d !== 0) return dir === 'desc' ? -d : d;
        }
        return 0;
      });
    };
    const find = (args: Row = {}) => order(t().filter((r) => match(r, args.where)), args.orderBy);
    const insert = (data: Row) => {
      checkFail(); checkJson(data);
      const row: Row = { ...(DEFAULTS[model] ?? {}), id: this.id(), createdAt: this.now(), updatedAt: this.now() };
      if (!('id' in UNIQUES[model].flat().reduce((o, k) => ({ ...o, [k]: 1 }), {}))) delete row.id;
      for (const [k, v] of Object.entries(data)) if (v !== undefined) row[k] = (v && typeof v === 'object' && !(v instanceof Date) && !Array.isArray(v) && 'increment' in v) ? (v as any).increment : v;
      checkUnique(row);
      t().push(row);
      record(() => { const i = t().indexOf(row); if (i >= 0) t().splice(i, 1); });
      return row;
    };
    const change = (row: Row, data: Row) => {
      checkFail(); checkJson(data);
      const before = { ...row };
      const trial = { ...row }; applyData(trial, data);
      checkUnique(trial, row);
      applyData(row, data);
      if (!('updatedAt' in data)) row.updatedAt = this.now();
      record(() => { for (const k of Object.keys(row)) delete row[k]; Object.assign(row, before); });
    };
    return {
      findUnique: async (a: Row) => shape(find(a)[0], a),
      findUniqueOrThrow: async (a: Row) => { const r = find(a)[0]; if (!r) throw new FakePrismaError('P2025', `${model} not found`); return shape(r, a); },
      findFirst: async (a: Row) => shape(find(a)[0], a),
      findMany: async (a: Row = {}) => {
        let rows = find(a);
        if (a.skip) rows = rows.slice(a.skip);
        if (a.take !== undefined) rows = rows.slice(0, a.take);
        return rows.map((r) => shape(r, a));
      },
      count: async (a: Row = {}) => find(a).length,
      aggregate: async (a: Row = {}) => {
        const rows = find(a); const out: Row = {};
        if (a._sum) { out._sum = {}; for (const k of Object.keys(a._sum)) { const vals = rows.map((r) => r[k]).filter((v) => v != null); out._sum[k] = vals.length ? vals.reduce((s, v) => s + asNum(v), 0) : null; } }
        if (a._count) out._count = rows.length;
        return out;
      },
      create: async (a: Row) => shape(insert(a.data), a),
      createMany: async (a: Row) => { for (const d of a.data) insert(d); return { count: a.data.length }; },
      update: async (a: Row) => { const r = find(a)[0]; if (!r) throw new FakePrismaError('P2025', `${model} not found`); change(r, a.data); return shape(r, a); },
      updateMany: async (a: Row) => { const rows = find(a); for (const r of rows) change(r, a.data); return { count: rows.length }; },
      upsert: async (a: Row) => {
        const r = find(a)[0];
        if (r) { change(r, a.update ?? {}); return shape(r, a); }
        return shape(insert(a.create), a);
      },
      delete: async (a: Row) => { const r = find(a)[0]; if (!r) throw new FakePrismaError('P2025', `${model} not found`); const i = t().indexOf(r); t().splice(i, 1); record(() => t().splice(i, 0, r)); return r; },
      deleteMany: async (a: Row = {}) => { const rows = find(a); for (const r of rows) { const i = t().indexOf(r); t().splice(i, 1); record(() => t().splice(i, 0, r)); } return { count: rows.length }; },
    };
  }
  private matchModel(model: string, row: Row, where: Row) { return (this as any)[`__match_${model}`](row, where); }
  private shapeModel(model: string, row: Row, args: Row) { return (this as any)[`__shape_${model}`](row, args); }

  // -------- convenience for tests
  seed(model: string, data: Row): Row { const row: Row = { ...(DEFAULTS[model] ?? {}), id: this.id(), createdAt: this.now(), updatedAt: this.now(), ...data }; this.tables[model].push(row); return row; }
  all(model: string): Row[] { return this.tables[model]; }
}

export const createFakePrisma = () => new FakePrisma();
