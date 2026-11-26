import React from 'react';
import { renderToString } from 'react-dom/server';
const API = 'http://localhost:4000/api/v1';
const XSS = '<script>alert(1)</script>';
const XSS2 = '"><img src=x onerror=alert(1)>';
const P = (items) => ({ items, total: items.length, page: 1, pageSize: 20 });
const ev = { id: 'e1', slug: 'youth-camp', title: 'Youth Camp ' + XSS, startsAt: '2026-12-05T09:00:00Z', location: 'Warri', imageUrl: null, status: 'REGISTRATION_OPEN', description: 'Fun.\n\nSecond paragraph ' + XSS2, registrationEnabled: true, capacity: 50, ministry: { name: 'Teens', slug: 'teens' }, organizer: 'TANM', registrationDeadline: null, endsAt: null };
const med = { id: 'm1', slug: 'fire-falls', title: 'Fire Falls ' + XSS, type: 'MESSAGE', speaker: 'Pastor Ada', topic: 'Fire', scripture: 'Acts 2', publishedAt: '2026-10-01T00:00:00Z', thumbnailAssetId: null, externalUrl: 'https://youtu.be/abcdefghijk', description: 'Message', fileAsset: null, series: { title: 'Aflame' }, event: { title: 'Youth Camp', slug: 'youth-camp' }, ministry: { name: 'Teens', slug: 'teens' } };
const fx = {
  '/site/home': { sections: [{ key: 'hero', title: 'Raise a flame', body: 'Hero body ' + XSS }], events: [ev], media: [med], announcements: [{ id: 'a', title: 'Camp', body: 'Open', isImportant: true }], ministries: [{ id: 'mi', slug: 'teens', name: 'Teens Choir', summary: 'Sing', imageUrl: null }], testimonies: [{ id: 't', slug: 't', title: 'Healed', authorName: 'A. Teen', body: 'God did it ' + XSS2 }] },
  '/site/settings/navigation': { key: 'navigation', value: [{ label: 'About', href: '/about' }, { label: 'Events', href: '/events' }] },
  '/site/settings/footer': { key: 'footer', value: { text: 'Raising a generation' } },
  '/site/settings/contact_info': { key: 'contact_info', value: { email: 'hi@tanm.test' } },
  '/content/pages/about': { title: 'About us', body: 'We are TANM.\n\nOur story ' + XSS },
  '/content/leadership': P([{ id: 'l', name: 'Pastor Ada', role: 'Lead', bio: 'Bio', imageUrl: null }]),
  '/content/faqs': P([{ id: 'f', question: 'Who?', answer: 'Us' }]),
  '/content/ministries': P([{ id: 'mi', slug: 'teens', name: 'Teens Choir ' + XSS, summary: 'Sing', imageUrl: null }]),
  '/content/ministries/teens': { id: 'mi', name: 'Teens Choir', summary: 'Sing', description: 'Desc ' + XSS2, imageUrl: null },
  '/content/events': P([ev]), '/content/events/youth-camp': ev,
  '/content/media': P([med]), '/content/media/fire-falls': med,
  '/content/resources': P([{ id: 'r', slug: 'guide', title: 'Study Guide', type: 'STUDY_GUIDE', summary: 'Learn', access: 'PUBLIC' }]),
  '/content/resources/guide': { slug: 'guide', title: 'Study Guide', type: 'STUDY_GUIDE', summary: 'Learn', body: 'Body ' + XSS, access: 'PUBLIC', fileAsset: null },
  '/content/campaigns': P([{ id: 'c', slug: 'harvest', title: 'Harvest', description: 'Gather', imageUrl: null, startsOn: '2026-11-01T00:00:00Z' }]),
  '/content/campaigns/harvest': { id: 'c', title: 'Harvest', description: 'Gather ' + XSS, imageUrl: null, startsOn: null, endsOn: null },
  '/content/series': P([{ id: 's', slug: 'aflame', title: 'Aflame', description: 'Series' }]),
  '/content/series/aflame': { id: 's', title: 'Aflame', description: 'Series ' + XSS },
  '/content/testimonies': P([{ id: 't', title: 'Healed', authorName: 'A. Teen', body: 'God did it ' + XSS2 }]),
  '/search': { hits: [{ type: 'Event', title: 'Youth Camp ' + XSS, summary: 'Fun', url: '/events/youth-camp' }] },
};
let apiDown = false;
globalThis.fetch = async (url) => {
  if (apiDown) throw new Error('ECONNREFUSED');
  const path = String(url).replace(API, '').split('?')[0];
  if (path in fx) return { ok: true, json: async () => fx[path] };
  return { ok: false, status: 404, json: async () => ({}) };
};
async function resolve(node) {
  if (node === null || node === undefined || typeof node !== 'object') return node;
  if (Array.isArray(node)) return Promise.all(node.map(resolve));
  if (!React.isValidElement(node)) return node;
  const { type, props } = node;
  if (typeof type === 'function' && type.constructor.name === 'AsyncFunction') return resolve(await type(props));
  if (props.children === undefined) return node;
  const kids = await resolve(props.children);
  const { children, ...rest } = props;
  return Array.isArray(kids) ? React.createElement(type, { ...rest, key: node.key }, ...kids) : React.createElement(type, { ...rest, key: node.key }, kids);
}
const { AuthProvider } = await import('/work/run/web/apps/web/lib/auth-context.tsx');
const { SiteChrome } = await import('/work/run/web/apps/web/components/SiteChrome.tsx');
const load = async (p) => (await import(`/work/run/web/apps/web/app/${p}`)).default;
const html = async (Page, props = {}, { chrome = false, search = '', params = {} } = {}) => {
  globalThis.__search = search; globalThis.__params = params;
  const page = await resolve(React.createElement(Page, props));
  const inner = chrome ? React.createElement(SiteChrome, { navigation: fx['/site/settings/navigation'].value, footerText: 'Raising a generation' }, page) : page;
  return renderToString(React.createElement(AuthProvider, null, inner));
};
let pass = 0, fail = 0; const failures = [];
const ok = (cond, label, detail = '') => { if (cond) { pass++; console.log('  PASS ' + label); } else { fail++; failures.push(label); console.log('  FAIL ' + label + (detail ? ' :: ' + detail : '')); } };
const hygiene = (name, h) => {
  ok(!/>undefined<|\bundefined\b(?![-\w])/.test(h.replace(/<script[\s\S]*?<\/script>/g, '')), `${name}: no "undefined" text`);
  ok(!/\[object Object\]|NaN/.test(h), `${name}: no "[object Object]" / NaN`);
  ok(!/javascript:/i.test(h), `${name}: no javascript: links`);
  ok(!/<script>alert\(1\)<\/script>/.test(h) && !/<img src=x onerror/.test(h), `${name}: hostile input is HTML-escaped`);
  const imgs = [...h.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
  ok(imgs.every((t) => /\balt=/.test(t)), `${name}: every <img> has alt (${imgs.length} img)`);
  const controls = [...h.matchAll(/<(input|select|textarea)\b[^>]*>/g)].filter((m) => !/type="(hidden|submit|checkbox)"/.test(m[0]) || /type="checkbox"/.test(m[0]));
  const unlabeled = controls.filter((m) => { if (/aria-label=/.test(m[0]) || /type="hidden"/.test(m[0])) return false; const before = h.slice(0, m.index); const lo = before.lastIndexOf('<label'); return !(lo >= 0 && before.indexOf('</label>', lo) === -1); });
  ok(unlabeled.length === 0, `${name}: every form control has a label (${controls.length} controls)`, unlabeled[0]?.[0]?.slice(0, 80));
  const links = [...h.matchAll(/<a\b[^>]*href="([^"]*)"/g)].map((m) => m[1]);
  ok(links.every((l) => l !== '' && l !== '#'), `${name}: no empty/# links (${links.length} links)`);
};
const check = async (name, fn, has = [], hasNot = []) => {
  console.log('\n# ' + name);
  let h;
  try { h = await fn(); } catch (e) { ok(false, `${name}: renders without throwing`, e.message); return; }
  ok(true, `${name}: renders without throwing`);
  for (const t of has) ok(h.includes(t), `${name}: shows "${t}"`);
  for (const t of hasNot) ok(!h.includes(t), `${name}: does not show "${t}"`);
  hygiene(name, h);
};

const slug = (s) => ({ params: Promise.resolve({ slug: s }) });
const sp = (o) => ({ searchParams: Promise.resolve(o) });
await check('home (with content)', async () => html(await load('page.tsx'), {}, { chrome: true }), ['Raise a flame', 'Youth Camp', 'Teens Choir', 'Fire Falls', 'A. Teen', 'brand-strip', 'Skip to content'], []);
{ const h = await html(await load('page.tsx'), {}, { chrome: true });
  const btn = [...h.matchAll(/<a [^>]*class="([^"]*)"[^>]*>Find an event<\/a>/g)].map((m) => m[1])[0] ?? '';
  console.log('\n# hero buttons keep readable text colours');
  ok(/bg-card/.test(btn) && /text-foreground/.test(btn), 'hero "Find an event" (white card) sets its own dark text colour', btn);
  const give = [...h.matchAll(/<a [^>]*class="([^"]*)"[^>]*>Give<\/a>/g)].map((m) => m[1]);
  ok(give.some((c) => /bg-highlight/.test(c) && /text-highlight-ink/.test(c)), 'yellow Give buttons use dark ink');
  ok(!/bg-brand(?![-\w])/.test(h) , 'no button uses the text-red as a background (dark-mode contrast)'); }
await check('about', async () => html(await load('about/page.tsx')), ['About us', 'Pastor Ada', 'Who?']);
await check('ministries', async () => html(await load('ministries/page.tsx')), ['Teens Choir']);
await check('ministry detail', async () => html(await load('ministries/[slug]/page.tsx'), slug('teens')), ['Teens Choir']);
await check('events', async () => html(await load('events/page.tsx'), sp({})), ['Youth Camp', 'Warri']);
await check('event detail (content hub)', async () => html(await load('events/[slug]/page.tsx'), slug('youth-camp')), ['Youth Camp', 'Warri', 'Fire Falls', 'A. Teen']);
await check('media', async () => html(await load('media/page.tsx'), sp({})), ['Fire Falls', 'Pastor Ada']);
await check('media detail (YouTube embed)', async () => html(await load('media/[slug]/page.tsx'), slug('fire-falls')), ['youtube-nocookie.com/embed/abcdefghijk', 'Acts 2']);
await check('resources', async () => html(await load('resources/page.tsx'), sp({})), ['Study Guide']);
await check('resource detail', async () => html(await load('resources/[slug]/page.tsx'), slug('guide')), ['Study Guide']);
await check('campaigns', async () => html(await load('campaigns/page.tsx')), ['Harvest']);
await check('campaign hub', async () => html(await load('campaigns/[slug]/page.tsx'), slug('harvest')), ['Harvest', 'Youth Camp', 'Fire Falls', 'A. Teen']);
await check('series', async () => html(await load('series/page.tsx')), ['Aflame']);
await check('series hub', async () => html(await load('series/[slug]/page.tsx'), slug('aflame')), ['Aflame', 'Fire Falls']);
await check('testimonies', async () => html(await load('testimonies/page.tsx')), ['Healed', 'A. Teen']);
await check('search results', async () => html(await load('search/page.tsx'), sp({ q: 'camp' })), ['Youth Camp', '/events/youth-camp']);
await check('search (too short)', async () => html(await load('search/page.tsx'), sp({ q: 'a' })), ['at least two characters']);
await check('cms page', async () => html(await load('p/[slug]/page.tsx'), slug('about')), ['About us', 'We are TANM']);

console.log('\n# missing content -> 404 (not a crash)');
for (const [p, s] of [['ministries/[slug]/page.tsx', 'nope'], ['events/[slug]/page.tsx', 'nope'], ['media/[slug]/page.tsx', 'nope'], ['resources/[slug]/page.tsx', 'nope'], ['p/[slug]/page.tsx', 'nope'], ['campaigns/[slug]/page.tsx', 'nope']]) {
  let threw = null; try { await html(await load(p), slug(s)); } catch (e) { threw = e; }
  ok(threw && threw.digest === 'NEXT_NOT_FOUND', `${p}: unknown slug triggers notFound()`);
}

console.log('\n# API unreachable -> graceful empty states (no crash)');
apiDown = true;
for (const [n, p, props] of [['home', 'page.tsx', {}], ['about', 'about/page.tsx', {}], ['ministries', 'ministries/page.tsx', {}], ['events', 'events/page.tsx', sp({})], ['media', 'media/page.tsx', sp({})], ['resources', 'resources/page.tsx', sp({})], ['campaigns', 'campaigns/page.tsx', {}], ['testimonies', 'testimonies/page.tsx', {}], ['search', 'search/page.tsx', sp({ q: 'abc' })]]) {
  let h = null, err = null; try { h = await html(await load(p), props); } catch (e) { err = e; }
  ok(!err && h && h.length > 200, `${n}: renders a page while the API is down`, err?.message);
}
apiDown = false;

console.log('\n# client pages: first render (loading/empty state) does not crash');
for (const [n, p, props, search] of [
  ['login', 'login/page.tsx', {}, 'next=/account'], ['register', 'register/page.tsx', {}, ''], ['forgot-password', 'forgot-password/page.tsx', {}, ''], ['reset-password', 'reset-password/page.tsx', {}, 'token=abc'],
  ['contact', 'contact/page.tsx', {}, ''], ['partnership', 'partnership/page.tsx', {}, ''], ['give', 'give/page.tsx', {}, ''], ['give/complete', 'give/complete/page.tsx', {}, 'reference=R1'],
  ['give/record', 'give/record/page.tsx', {}, ''], ['account', 'account/page.tsx', {}, ''], ['partner', 'partner/page.tsx', {}, ''], ['partner/giving', 'partner/giving/page.tsx', {}, ''],
  ['admin dashboard', 'admin/page.tsx', {}, ''], ['admin users', 'admin/users/page.tsx', {}, ''], ['admin partnership', 'admin/partnership/page.tsx', {}, ''], ['admin giving', 'admin/giving/page.tsx', {}, ''],
  ['admin reports', 'admin/reports/page.tsx', {}, ''], ['admin audit', 'admin/audit/page.tsx', {}, ''], ['admin settings', 'admin/settings/page.tsx', {}, ''], ['admin notifications', 'admin/notifications/page.tsx', {}, ''], ['admin contact', 'admin/contact/page.tsx', {}, ''],
]) {
  await check(n, async () => html(await load(p), props, { search }), [], []);
}
for (const e of ['media', 'events', 'resources', 'ministries', 'testimonies', 'pages', 'faqs', 'leadership', 'sections', 'announcements', 'campaigns', 'series']) {
  await check(`admin content manager (${e})`, async () => html(await load('admin/content/[entity]/page.tsx'), {}, { params: { entity: e } }), ['New ']);
}
await check('admin content manager (unknown type)', async () => html(await load('admin/content/[entity]/page.tsx'), {}, { params: { entity: 'bogus' } }), ['Unknown content type']);

console.log('\n# login/register forms expose labelled fields');
for (const [p, labels] of [['login/page.tsx', ['Email', 'Password']], ['register/page.tsx', ['First name', 'Last name', 'Email', 'Password']], ['contact/page.tsx', ['Your name', 'Email', 'Message']], ['give/page.tsx', ['Custom amount', 'I want to give toward']]]) {
  const h = await html(await load(p));
  for (const l of labels) ok(h.includes(l), `${p}: has "${l}" field`);
}
console.log(`\nRESULT: ${pass} passed, ${fail} failed, ${pass + fail} total`);
if (failures.length) { console.log('FAILURES:'); failures.forEach((f) => console.log(' - ' + f)); }
process.exit(fail ? 1 : 0);
