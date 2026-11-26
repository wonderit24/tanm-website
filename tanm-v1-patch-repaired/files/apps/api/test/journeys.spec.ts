/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuditController } from '../src/audit/audit.controller.js';
import { AuthService } from '../src/auth/auth.service.js';
import { PermissionsGuard } from '../src/auth/permissions.guard.js';
import { ENTITIES } from '../src/cms/content.config.js';
import { ContentService } from '../src/cms/content.service.js';
import { SiteController } from '../src/cms/site.controller.js';
import { EventsController } from '../src/events/events.controller.js';
import { EventsService } from '../src/events/events.service.js';
import { GivingController } from '../src/giving/giving.controller.js';
import { PartnersController } from '../src/partners/partners.controller.js';
import { PartnersService } from '../src/partners/partners.service.js';
import { PartnershipController } from '../src/partnership/partnership.controller.js';
import { ReportsController } from '../src/reports/reports.controller.js';
import { UsersController } from '../src/users/users.controller.js';
import { auditActions, charge, grant, makeWorld, receipts, records, seedUser, webhookBody } from './support/world.js';

/** One shared world: the journeys below are a single story, executed in order. */
const w = makeWorld();
const jwt = { signAsync: vi.fn(async () => 'access-token') };
const config = { get: vi.fn() };
const auth = new AuthService(w.db as never, jwt as never, config as never, w.mail as never, w.audit, w.permissions);
const partners = new PartnersService(w.db as never, w.audit, w.notifications);
const year = new Date().getUTCFullYear();
const ids: Record<string, string> = {};
const asUser = (id: string) => ({ userId: id, email: `${id}@x.test` });

describe('A. a new user registers and logs in', () => {
  it('registers with a normalised email and never exposes or stores the plain password', async () => {
    const user = await auth.register({ email: '  Grace.Hopper@Example.COM ', password: 'correct horse battery', firstName: ' Grace ' });
    ids.grace = user.id;
    expect(user).toMatchObject({ email: 'grace.hopper@example.com', firstName: 'Grace', isActive: true });
    expect(JSON.stringify(user)).not.toContain('correct horse');
    expect(user).not.toHaveProperty('passwordHash');
    const stored = w.db.all('user')[0];
    expect(stored.passwordHash).not.toContain('correct horse');
    expect(stored.passwordHash.startsWith('$')).toBe(true);
  });
  it('rejects a duplicate email', async () => {
    await expect(auth.register({ email: 'GRACE.HOPPER@example.com', password: 'another password 1' })).rejects.toThrow(ConflictException);
  });
  it('logs in with the right password only; unknown email and wrong password are indistinguishable', async () => {
    const ok = await auth.login({ email: 'grace.hopper@example.com', password: 'correct horse battery' });
    expect(ok.accessToken).toBe('access-token');
    expect(ok.user).not.toHaveProperty('passwordHash');
    const wrong = await auth.login({ email: 'grace.hopper@example.com', password: 'wrong wrong wrong' }).catch((e) => e);
    const unknown = await auth.login({ email: 'nobody@example.com', password: 'whatever whatever' }).catch((e) => e);
    expect(wrong).toBeInstanceOf(UnauthorizedException);
    expect(unknown).toBeInstanceOf(UnauthorizedException);
    expect(wrong.message).toBe(unknown.message);
  });
  it('a deactivated account cannot log in', async () => {
    const u = await auth.register({ email: 'off@example.com', password: 'password password' });
    w.db.all('user').find((x) => x.id === u.id)!.isActive = false;
    await expect(auth.login({ email: 'off@example.com', password: 'password password' })).rejects.toThrow(UnauthorizedException);
  });
  it('refresh tokens are stored only as hashes and rotate', async () => {
    const raw = await auth.createRefreshToken(ids.grace, 'test-agent');
    expect(JSON.stringify(w.db.all('refreshToken'))).not.toContain(raw);
    const rotated = await auth.rotateRefreshToken(raw);
    expect(rotated.refreshToken).not.toBe(raw);
    await expect(auth.rotateRefreshToken(raw)).rejects.toThrow(UnauthorizedException); // reuse (inside grace window) is refused
  });
  it('a fresh account has no roles, no permissions and no partner record', async () => {
    expect(await auth.getCurrentUser(ids.grace)).toMatchObject({ roles: [], permissions: [], partner: null });
  });
});

describe('B-D. partnership application, officer review, exactly one partner', () => {
  it('B: the user submits an application', async () => {
    const app = (await w.partnership.submitApplication(ids.grace, 'Heart for teenagers')) as { id: string };
    ids.app = app.id;
    expect(w.db.all('partnershipApplication')[0].status).toBe('SUBMITTED');
  });
  it('C: only a holder of the permission passes the real guard; the officer then reviews', async () => {
    const officer = seedUser(w.db, 'officer@x.test');
    ids.officer = officer.id as string;
    grant(w.db, ids.officer, 'Partnership Officer', ['partnership.approve_application', 'partnership.view_applications']);
    const guard = new PermissionsGuard(new Reflector(), w.db as never);
    const ctx = (userId: string) => ({ getHandler: () => PartnershipController.prototype.review, getClass: () => PartnershipController, switchToHttp: () => ({ getRequest: () => ({ user: asUser(userId) }) }) }) as never;
    await expect(guard.canActivate(ctx(ids.grace))).rejects.toThrow(ForbiddenException);
    await expect(guard.canActivate(ctx(ids.officer))).resolves.toBe(true);
    const reviewed = await w.partnership.reviewApplication(ids.app, ids.officer, 'APPROVED', 'Welcome');
    expect(reviewed.status).toBe('APPROVED');
  });
  it('D: approval produced exactly one partner, linked to the applicant, ACTIVE', async () => {
    expect(w.db.all('partner')).toHaveLength(1);
    expect(w.db.all('partner')[0]).toMatchObject({ userId: ids.grace, applicationId: ids.app, status: 'ACTIVE' });
    expect((await auth.getCurrentUser(ids.grace)).partner).toMatchObject({ status: 'ACTIVE' });
    await expect(w.partnership.reviewApplication(ids.app, ids.officer, 'APPROVED')).rejects.toThrow(ConflictException);
    expect(w.db.all('partner')).toHaveLength(1);
  });
});

describe('F-I. online giving through to a single recognised gift', () => {
  it('F: initiating a gift creates a pending intent and transaction and records no giving yet', async () => {
    const res = await w.giving.startOnlineGift(asUser(ids.grace), { amount: 10000, purpose: 'PARTNERSHIP' });
    ids.ref = res.reference;
    expect(res.authorizationUrl).toContain(res.reference);
    expect(w.db.all('paymentTransaction')[0]).toMatchObject({ status: 'PENDING', amount: 10000 });
    expect(records(w)).toHaveLength(0);
  });
  it('G: a successful Paystack payment creates exactly one VERIFIED record linked to the partner, plus a receipt', async () => {
    w.provider.verify.mockResolvedValue(charge(ids.ref, 10000));
    await w.giving.handleWebhook(webhookBody(ids.ref, 501), 'sig');
    expect(records(w)).toHaveLength(1);
    expect(records(w)[0]).toMatchObject({ status: 'VERIFIED', source: 'ELECTRONIC', donorUserId: ids.grace, partnerId: w.db.all('partner')[0].id, purpose: 'PARTNERSHIP' });
    expect(receipts(w)).toHaveLength(1);
  });
  it('H: a duplicate webhook delivery does not duplicate the gift', async () => {
    await w.giving.handleWebhook(webhookBody(ids.ref, 501), 'sig');
    await w.giving.handleWebhook(webhookBody(ids.ref, 502), 'sig'); // same payment, new event id
    expect(records(w)).toHaveLength(1);
    expect(receipts(w)).toHaveLength(1);
  });
  it('I: a failed delivery can be retried and then completes exactly once', async () => {
    const res = await w.giving.startOnlineGift(asUser(ids.grace), { amount: 2000, purpose: 'GENERAL' });
    w.provider.verify.mockRejectedValueOnce(new Error('provider timeout'));
    w.provider.verify.mockResolvedValue(charge(res.reference, 2000));
    await expect(w.giving.handleWebhook(webhookBody(res.reference, 601), 'sig')).rejects.toThrow('provider timeout');
    expect(records(w)).toHaveLength(1);
    await w.giving.handleWebhook(webhookBody(res.reference, 601), 'sig');
    expect(records(w)).toHaveLength(2);
    expect(w.db.all('paymentWebhookEvent').find((e) => e.eventKey.endsWith(':601'))).toMatchObject({ status: 'PROCESSED', attempts: 2 });
  });
});

describe('J-L. manual giving, corrections and audit rollback', () => {
  it('J: a manual gift stays unverified until a different authorised person verifies it', async () => {
    const finance = seedUser(w.db, 'finance@x.test');
    ids.finance = finance.id as string;
    grant(w.db, ids.finance, 'Finance Officer', ['finance.verify_giving', 'finance.correct_giving']);
    const manual = (await w.giving.submitManual(asUser(ids.grace), { amount: 4000, givenOn: new Date().toISOString(), purpose: 'GENERAL', method: 'BANK_TRANSFER', reference: 'TELLER-9' })) as { id: string };
    ids.manual = manual.id;
    expect(w.db.all('givingRecord').find((r) => r.id === ids.manual)!.status).toBe('PENDING_VERIFICATION');
    expect((await w.giving.statement(ids.grace, year)).total).toBe('12000.00'); // 10,000 + 2,000 online; the 4,000 is not counted
    await expect(w.giving.review(ids.grace, ids.manual, 'VERIFY')).rejects.toThrow(ForbiddenException);
    await w.giving.review(ids.finance, ids.manual, 'VERIFY');
    expect((await w.giving.statement(ids.grace, year)).total).toBe('16000.00');
  });
  it('K: a correction needs a reason and leaves a mandatory audit record with before/after values', async () => {
    await expect(w.giving.correct(ids.finance, ids.manual, { reason: '', notes: 'x' })).rejects.toThrow(BadRequestException);
    await w.giving.correct(ids.finance, ids.manual, { reason: 'Teller slip shows 4,200', amount: 4200 });
    const entry = w.db.all('auditLog').find((a) => a.action === 'giving.record_corrected')!;
    expect(entry.metadata).toMatchObject({ reason: 'Teller slip shows 4,200' });
    expect(Number(entry.previousState.amount)).toBe(4000);
    expect(Number(entry.newState.amount)).toBe(4200);
  });
  it('L: if the audit write fails, the financial change is rolled back', async () => {
    w.db.failNext = { model: 'auditLog', error: new Error('audit down') };
    await expect(w.giving.correct(ids.finance, ids.manual, { reason: 'try again', amount: 9999 })).rejects.toThrow('audit down');
    expect(w.db.all('givingRecord').find((r) => r.id === ids.manual)!.amount).toBe(4200);
  });
});

describe('E. a partner can only access their own information', () => {
  it('another user sees none of Grace\'s giving, receipts, statements or commitments', async () => {
    const other = seedUser(w.db, 'other@x.test');
    ids.other = other.id as string;
    const otherApp = (await w.partnership.submitApplication(ids.other)) as { id: string };
    await w.partnership.reviewApplication(otherApp.id, ids.officer, 'APPROVED');
    const mine = await w.giving.myRecords(ids.grace);
    expect(mine.length).toBe(3);
    expect(await w.giving.myRecords(ids.other)).toEqual([]);
    for (const r of w.db.all('givingRecord')) await expect(w.giving.receiptForUser(ids.other, r.id)).rejects.toThrow(NotFoundException);
    expect((await w.giving.statement(ids.other, year)).total).toBe('0.00');
    expect((await partners.dashboard(ids.other)).giving.thisYear).toBe('0.00');
    const commitment = await partners.createCommitment(ids.grace, { frequency: 'MONTHLY', amount: 5000 });
    await expect(partners.updateCommitment(ids.other, (commitment as { id: string }).id, { isActive: false })).rejects.toThrow(NotFoundException);
    expect(await partners.listCommitments(ids.other)).toEqual([]);
    await expect(w.giving.resubmitManual(asUser(ids.other), ids.manual, { amount: 1, givenOn: new Date().toISOString(), purpose: 'GENERAL', method: 'CASH' })).rejects.toThrow();
  });
  it('a non-partner cannot open the partner portal', async () => {
    const plain = seedUser(w.db, 'plain@x.test');
    await expect(partners.dashboard(plain.id as string)).rejects.toThrow(ForbiddenException);
  });
});

describe('M. unauthorised users cannot reach restricted administrative functions', () => {
  const inventory: [string, any, string, string][] = [
    ['PartnershipController', PartnershipController, 'listAll', 'partnership.view_applications'],
    ['PartnershipController', PartnershipController, 'review', 'partnership.approve_application'],
    ['GivingController', GivingController, 'adminList', 'finance.view_giving'],
    ['GivingController', GivingController, 'adminGet', 'finance.view_giving'],
    ['GivingController', GivingController, 'transactions', 'finance.view_transactions'],
    ['GivingController', GivingController, 'review', 'finance.verify_giving'],
    ['GivingController', GivingController, 'correct', 'finance.correct_giving'],
    ['PartnersController', PartnersController, 'adminList', 'partnership.view_applications'],
    ['PartnersController', PartnersController, 'setStatus', 'partnership.manage_partners'],
    ['UsersController', UsersController, 'list', 'users.view'],
    ['UsersController', UsersController, 'roles', 'users.view'],
    ['UsersController', UsersController, 'setRoles', 'users.manage'],
    ['UsersController', UsersController, 'setActive', 'users.manage'],
    ['AuditController', AuditController, 'list', 'audit.view'],
    ['ReportsController', ReportsController, 'giving', 'finance.view_reports'],
    ['ReportsController', ReportsController, 'givingCsv', 'finance.view_reports'],
    ['ReportsController', ReportsController, 'partners', 'reports.view'],
    ['EventsController', EventsController, 'registrations', 'events.view_registrations'],
    ['EventsController', EventsController, 'remind', 'events.manage'],
    ['EventsController', EventsController, 'attendance', 'events.manage'],
    ['SiteController', SiteController, 'allSettings', 'settings.manage'],
    ['SiteController', SiteController, 'saveSetting', 'settings.manage'],
    ['SiteController', SiteController, 'contactList', 'communications.manage'],
  ];
  it('every listed admin handler declares exactly the permission we expect', () => {
    for (const [name, cls, method, perm] of inventory) {
      const declared = (cls.prototype[method] as any)?.__meta?.requiredPermissions;
      expect(declared, `${name}.${method} must declare a permission`).toEqual([perm]);
    }
  });
  it('the real guard denies a user without the role, denies the wrong role, and admits the right role', async () => {
    const guard = new PermissionsGuard(new Reflector(), w.db as never);
    const wrongRole = seedUser(w.db, 'wrongrole@x.test');
    const nobody = seedUser(w.db, 'nobody@x.test');
    grant(w.db, wrongRole.id as string, 'Event Manager', ['events.manage']);
    for (const [name, cls, method, perm] of inventory) {
      const ctx = (userId: string | undefined) => ({ getHandler: () => cls.prototype[method], getClass: () => cls, switchToHttp: () => ({ getRequest: () => ({ user: userId ? asUser(userId) : undefined }) }) }) as never;
      await expect(guard.canActivate(ctx(undefined)), `${name}.${method} anonymous`).rejects.toThrow(ForbiddenException);
      await expect(guard.canActivate(ctx(nobody.id as string)), `${name}.${method} no role`).rejects.toThrow(ForbiddenException);
      if (perm !== 'events.manage') await expect(guard.canActivate(ctx(wrongRole.id as string)), `${name}.${method} wrong role`).rejects.toThrow(ForbiddenException);
      const holder = seedUser(w.db, `holder-${name}-${method}@x.test`);
      grant(w.db, holder.id as string, `Role-${perm}`, [perm]);
      await expect(guard.canActivate(ctx(holder.id as string)), `${name}.${method} holder`).resolves.toBe(true);
    }
  });
  it('a route needing SEVERAL permissions requires ALL of them (holding only one is not enough)', async () => {
    const guard = new PermissionsGuard(new Reflector(), w.db as never);
    const handler: any = () => undefined;
    handler.__meta = { requiredPermissions: ['finance.view_giving', 'finance.verify_giving'] };
    const ctx = (userId: string) => ({ getHandler: () => handler, getClass: () => class {}, switchToHttp: () => ({ getRequest: () => ({ user: asUser(userId) }) }) }) as never;
    const partial = seedUser(w.db, 'partial@x.test').id as string;
    grant(w.db, partial, 'Viewer Only', ['finance.view_giving']);
    const both = seedUser(w.db, 'both@x.test').id as string;
    grant(w.db, both, 'Viewer And Verifier', ['finance.view_giving', 'finance.verify_giving']);
    await expect(guard.canActivate(ctx(partial))).rejects.toThrow(ForbiddenException);
    await expect(guard.canActivate(ctx(both))).resolves.toBe(true);
  });
  it('a route with NO declared permission is denied rather than left open', async () => {
    const guard = new PermissionsGuard(new Reflector(), w.db as never);
    const handler: any = () => undefined;
    const u = seedUser(w.db, 'any@x.test').id as string;
    await expect(guard.canActivate({ getHandler: () => handler, getClass: () => class {}, switchToHttp: () => ({ getRequest: () => ({ user: asUser(u) }) }) } as never)).rejects.toThrow(ForbiddenException);
  });
  it('permission checks are not cached across role changes: revoking a role takes effect on the next request', async () => {
    const guard = new PermissionsGuard(new Reflector(), w.db as never);
    const u = seedUser(w.db, 'temp@x.test');
    grant(w.db, u.id as string, 'Temp Finance', ['finance.view_giving']);
    const ctx = { getHandler: () => GivingController.prototype.adminList, getClass: () => GivingController, switchToHttp: () => ({ getRequest: () => ({ user: asUser(u.id as string) }) }) } as never;
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    w.db.tables.userRole = w.db.tables.userRole.filter((r) => r.userId !== u.id);
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });
});

describe('N. event registration', () => {
  const events = new EventsService(w.db as never, w.audit, w.notifications);
  const future = new Date(Date.now() + 7 * 86_400_000);
  it('enforces capacity, duplicates and cancellation', async () => {
    const ev = w.db.seed('event', { slug: 'camp', title: 'Youth Camp', status: 'REGISTRATION_OPEN', registrationEnabled: true, capacity: 2, startsAt: future });
    const [a, b, c] = ['ea', 'eb', 'ec'].map((n) => seedUser(w.db, `${n}@x.test`).id as string);
    await events.register(a, ev.id as string);
    await events.register(b, ev.id as string);
    await expect(events.register(a, ev.id as string)).rejects.toThrow(ConflictException); // duplicate
    await expect(events.register(c, ev.id as string)).rejects.toThrow(ConflictException); // full
    await events.cancel(b, ev.id as string);
    await events.register(c, ev.id as string); // freed place
    expect(w.db.all('eventRegistration').filter((r) => r.eventId === ev.id && r.status === 'REGISTERED')).toHaveLength(2);
    expect((await events.myRegistrations(a)).length).toBe(1);
  });
  it('refuses closed events, passed deadlines and unknown events', async () => {
    const u = seedUser(w.db, 'late@x.test').id as string;
    const closed = w.db.seed('event', { slug: 'closed', title: 'Closed', status: 'REGISTRATION_CLOSED', registrationEnabled: true, startsAt: future });
    const late = w.db.seed('event', { slug: 'late', title: 'Late', status: 'REGISTRATION_OPEN', registrationEnabled: true, startsAt: future, registrationDeadline: new Date(Date.now() - 1000) });
    await expect(events.register(u, closed.id as string)).rejects.toThrow(BadRequestException);
    await expect(events.register(u, late.id as string)).rejects.toThrow(BadRequestException);
    await expect(events.register(u, 'missing')).rejects.toThrow(NotFoundException);
  });
});

describe('O. CMS-managed content appears correctly on the public website', () => {
  const content = new ContentService(w.db as never, w.audit, w.permissions);
  it('follows draft -> review -> approval/publication with the right permissions, and appears/disappears publicly', async () => {
    const editor = seedUser(w.db, 'editor@x.test').id as string;
    const publisher = seedUser(w.db, 'publisher@x.test').id as string;
    grant(w.db, editor, 'Editor', ['content.manage']);
    grant(w.db, publisher, 'Publisher', ['content.manage', 'content.publish']);
    const draft = (await content.create(ENTITIES.media, editor, { type: 'MESSAGE', title: 'Fire Falls', speaker: 'Pastor Ada', scripture: 'Acts 2' })) as { id: string; slug: string; status: string };
    expect(draft).toMatchObject({ status: 'DRAFT', slug: 'fire-falls' });
    expect((await content.listPublic(ENTITIES.media, {}, {})).items).toHaveLength(0); // drafts are never public
    await expect(content.getPublic(ENTITIES.media, 'fire-falls', {})).rejects.toThrow(NotFoundException);

    await content.transition(ENTITIES.media, editor, draft.id, 'IN_REVIEW');
    await expect(content.transition(ENTITIES.media, editor, draft.id, 'PUBLISHED')).rejects.toThrow(ForbiddenException);
    await content.transition(ENTITIES.media, publisher, draft.id, 'PUBLISHED');
    const pub = await content.listPublic(ENTITIES.media, { q: 'Ada' }, {});
    expect(pub.items.map((i) => i.title)).toEqual(['Fire Falls']);
    expect(await content.getPublic(ENTITIES.media, 'fire-falls', {})).toMatchObject({ speaker: 'Pastor Ada', publishedAt: expect.any(Date) });

    await content.transition(ENTITIES.media, publisher, draft.id, 'DRAFT');
    expect((await content.listPublic(ENTITIES.media, {}, {})).items).toHaveLength(0);
    expect(auditActions(w).filter((a) => a.startsWith('content.media'))).toContain('content.media.status_changed');
  });
  it('rejects fields a client must not set (status, ids) and unauthorised writers', async () => {
    const editor = seedUser(w.db, 'editor2@x.test').id as string;
    const nobody = seedUser(w.db, 'nobody2@x.test').id as string;
    grant(w.db, editor, 'Editor2', ['content.manage']);
    await expect(content.create(ENTITIES.media, editor, { type: 'MESSAGE', title: 'x', status: 'PUBLISHED' })).rejects.toThrow(BadRequestException);
    await expect(content.create(ENTITIES.media, nobody, { type: 'MESSAGE', title: 'x' })).rejects.toThrow(ForbiddenException);
  });
  it('testimonies need consent before publication; members-only resources stay out of public lists', async () => {
    const publisher = seedUser(w.db, 'pub2@x.test').id as string;
    grant(w.db, publisher, 'Publisher2', ['content.manage', 'content.publish']);
    const t = (await content.create(ENTITIES.testimonies, publisher, { title: 'Healed', authorName: 'A. Teen', body: 'God did it.' })) as { id: string };
    await expect(content.transition(ENTITIES.testimonies, publisher, t.id, 'PUBLISHED')).rejects.toThrow(BadRequestException);
    await content.update(ENTITIES.testimonies, publisher, t.id, { consentConfirmed: true });
    await content.transition(ENTITIES.testimonies, publisher, t.id, 'PUBLISHED');
    expect((await content.listPublic(ENTITIES.testimonies, {}, {})).items).toHaveLength(1);

    const r = (await content.create(ENTITIES.resources, publisher, { title: 'Partner Guide', type: 'DOCUMENT', access: 'PARTNERS', body: 'secret body' })) as { id: string; slug: string };
    await content.transition(ENTITIES.resources, publisher, r.id, 'PUBLISHED');
    expect((await content.listPublic(ENTITIES.resources, {}, {})).items).toHaveLength(0);
    expect((await content.listPublic(ENTITIES.resources, {}, { userId: ids.other })).items).toHaveLength(1); // an active partner sees it
    expect(await content.getPublic(ENTITIES.resources, r.slug, {})).toMatchObject({ locked: true, body: null });
  });
});
