// Minimal Vitest-compatible API (describe/it/expect/vi) used ONLY to execute the specs where real Vitest is not installed.
const root = { name: '', tests: [], children: [], before: [], after: [] };
let cur = root;
export const __root = root;
export function __reset() { root.tests = []; root.children = []; root.before = []; root.after = []; cur = root; }
export function describe(name, fn) { const s = { name, tests: [], children: [], before: [], after: [], parent: cur }; cur.children.push(s); const p = cur; cur = s; fn(); cur = p; }
export function it(name, fn) { cur.tests.push({ name, fn }); }
export const test = it;
export const beforeEach = (fn) => cur.before.push(fn);
export const afterEach = (fn) => cur.after.push(fn);

// ---------- asymmetric matchers
class Asym { constructor(kind, v) { this.kind = kind; this.v = v; } }
const isA = (x) => x instanceof Asym;
function eq(a, b, partial = false) {
  if (isA(b)) {
    if (b.kind === 'any') { const C = b.v; if (C === String) return typeof a === 'string'; if (C === Number) return typeof a === 'number'; if (C === Boolean) return typeof a === 'boolean'; if (C === Object) return typeof a === 'object' && a !== null; if (C === Function) return typeof a === 'function'; return a instanceof C; }
    if (b.kind === 'anything') return a !== null && a !== undefined;
    if (b.kind === 'stringMatching') return typeof a === 'string' && (b.v instanceof RegExp ? b.v.test(a) : a.includes(b.v));
    if (b.kind === 'objectContaining') return a !== null && typeof a === 'object' && Object.keys(b.v).every((k) => k in a && eq(a[k], b.v[k], false));
  }
  if (a === b) return true;
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return Object.is(a, b);
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => eq(x, b[i], partial));
  const bk = Object.keys(b).filter((k) => !(b[k] === undefined && !partial));
  if (partial) return bk.every((k) => eq(a[k], b[k], true));
  const ak = Object.keys(a).filter((k) => a[k] !== undefined);
  const bk2 = Object.keys(b).filter((k) => b[k] !== undefined);
  return ak.length === bk2.length && bk2.every((k) => k in a && eq(a[k], b[k]));
}
const show = (v) => { try { return typeof v === 'function' ? '[Function]' : JSON.stringify(v, (_, x) => (x instanceof Date ? x.toISOString() : typeof x === 'bigint' ? String(x) : x)); } catch { return String(v); } };

function matchers(actual, negate, msg, mode) {
  const fail = (m) => { throw new Error((msg ? msg + ': ' : '') + m); };
  const check = (pass, text) => { if (negate ? pass : !pass) fail((negate ? 'expected NOT: ' : '') + text); };
  const errMatches = (e, exp) => {
    if (exp === undefined) return true;
    if (typeof exp === 'string') return String(e?.message ?? e).includes(exp);
    if (exp instanceof RegExp) return exp.test(String(e?.message ?? e));
    if (typeof exp === 'function') return e instanceof exp;
    if (exp && exp.message) return e?.message === exp.message;
    return false;
  };
  const m = {
    toBe: (x) => check(Object.is(actual, x), `expected ${show(actual)} to be ${show(x)}`),
    toEqual: (x) => check(eq(actual, x), `expected ${show(actual)} to equal ${show(x)}`),
    toMatchObject: (x) => check(eq(actual, x, true), `expected ${show(actual)} to match ${show(x)}`),
    toBeTruthy: () => check(!!actual, `expected ${show(actual)} to be truthy`),
    toBeFalsy: () => check(!actual, `expected ${show(actual)} to be falsy`),
    toBeNull: () => check(actual === null, `expected ${show(actual)} to be null`),
    toBeUndefined: () => check(actual === undefined, `expected ${show(actual)} to be undefined`),
    toBeDefined: () => check(actual !== undefined, `expected value to be defined`),
    toBeInstanceOf: (C) => check(actual instanceof C, `expected instance of ${C?.name}`),
    toBeLessThan: (n) => check(actual < n, `expected ${actual} < ${n}`),
    toBeGreaterThan: (n) => check(actual > n, `expected ${actual} > ${n}`),
    toHaveLength: (n) => check(actual?.length === n, `expected length ${n}, got ${actual?.length}`),
    toContain: (x) => check(typeof actual === 'string' ? actual.includes(x) : Array.isArray(actual) && actual.some((i) => eq(i, x)), `expected ${show(actual)} to contain ${show(x)}`),
    toMatch: (r) => check(r instanceof RegExp ? r.test(actual) : String(actual).includes(r), `expected ${show(actual)} to match ${r}`),
    toHaveProperty: (k) => check(actual !== null && typeof actual === 'object' && k in actual, `expected property ${k}`),
    toHaveBeenCalled: () => check(actual.mock.calls.length > 0, `expected mock to have been called`),
    toHaveBeenCalledTimes: (n) => check(actual.mock.calls.length === n, `expected ${n} calls, got ${actual.mock.calls.length}`),
    toHaveBeenCalledWith: (...args) => check(actual.mock.calls.some((c) => eq(c, args)), `expected a call with ${show(args)}; calls were ${show(actual.mock.calls)}`),
    toThrow: (exp) => {
      let thrown, did = false;
      try { actual(); } catch (e) { thrown = e; did = true; }
      check(did && errMatches(thrown, exp), did ? `threw ${thrown?.name}: ${thrown?.message}, expected ${exp?.name ?? show(exp)}` : 'expected function to throw');
    },
  };
  return m;
}
function wrap(actual, negate, msg, mode) {
  if (mode === 'rejects') {
    const out = {};
    for (const k of Object.keys(matchers(null, false, msg))) out[k] = async (...a) => {
      let err, ok = false;
      try { await actual; ok = true; } catch (e) { err = e; }
      if (ok) { if (negate) return; throw new Error((msg ? msg + ': ' : '') + 'expected promise to reject, but it resolved'); }
      if (k === 'toThrow') { const exp = a[0]; const pass = exp === undefined || (typeof exp === 'string' ? String(err?.message).includes(exp) : exp instanceof RegExp ? exp.test(err?.message) : err instanceof exp); if (negate ? pass : !pass) throw new Error((msg ? msg + ': ' : '') + `rejected with ${err?.name}: ${err?.message}, expected ${exp?.name ?? exp}`); return; }
      return matchers(err, negate, msg)[k](...a);
    };
    return out;
  }
  if (mode === 'resolves') {
    const out = {};
    for (const k of Object.keys(matchers(null, false, msg))) out[k] = async (...a) => matchers(await actual, negate, msg)[k](...a);
    return out;
  }
  const base = matchers(actual, negate, msg);
  return base;
}
export function expect(actual, msg) {
  const e = wrap(actual, false, msg);
  e.not = wrap(actual, true, msg);
  e.rejects = wrap(actual, false, msg, 'rejects'); e.rejects.not = wrap(actual, true, msg, 'rejects');
  e.resolves = wrap(actual, false, msg, 'resolves'); e.resolves.not = wrap(actual, true, msg, 'resolves');
  return e;
}
expect.objectContaining = (v) => new Asym('objectContaining', v);
expect.any = (C) => new Asym('any', C);
expect.anything = () => new Asym('anything');
expect.stringMatching = (r) => new Asym('stringMatching', r);

// ---------- vi.fn
export const vi = {
  fn(impl) {
    let queue = [], def = impl;
    const f = function (...args) {
      f.mock.calls.push(args);
      const one = queue.length ? queue.shift() : def;
      let r;
      try { r = one ? one(...args) : undefined; f.mock.results.push({ type: 'return', value: r }); return r; } catch (e) { f.mock.results.push({ type: 'throw', value: e }); throw e; }
    };
    f.mock = { calls: [], results: [] };
    f.mockImplementation = (fn) => { def = fn; return f; };
    f.mockReturnValue = (v) => { def = () => v; return f; };
    f.mockResolvedValue = (v) => { def = () => Promise.resolve(v); return f; };
    f.mockRejectedValue = (e) => { def = () => Promise.reject(e); return f; };
    f.mockResolvedValueOnce = (v) => { queue.push(() => Promise.resolve(v)); return f; };
    f.mockRejectedValueOnce = (e) => { queue.push(() => Promise.reject(e)); return f; };
    f.mockReturnValueOnce = (v) => { queue.push(() => v); return f; };
    f.mockClear = () => { f.mock.calls = []; f.mock.results = []; return f; };
    f.mockReset = () => { f.mockClear(); queue = []; def = undefined; return f; };
    return f;
  },
};
