import { describe, expect, it } from 'vitest';
import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { auditActions, makeWorld, seedUser, type World } from '../../test/support/world.js';

async function setup() {
  const w = makeWorld();
  const applicant = seedUser(w.db, 'applicant@x.test');
  const officer = seedUser(w.db, 'officer@x.test');
  const app = (await w.partnership.submitApplication(applicant.id as string, 'I want to serve')) as { id: string };
  w.db.all('auditLog').length = 0; w.db.all('notification').length = 0; w.mail.send.mockClear();
  return { w, applicant, officer, app };
}
const application = (w: World, id: string) => w.db.all('partnershipApplication').find((a) => a.id === id)!;
const auditDown = () => ({ model: 'auditLog', error: new Error('audit store unavailable') });

describe('partnership: submission', () => {
  it('creates a SUBMITTED application with an audit entry and a notification, atomically', async () => {
    const w = makeWorld();
    const u = seedUser(w.db, 'a@x.test');
    const app = (await w.partnership.submitApplication(u.id as string, '  hello  ')) as { id: string; status: string };
    expect(application(w, app.id)).toMatchObject({ status: 'SUBMITTED', motivation: 'hello', applicantId: u.id });
    expect(auditActions(w)).toEqual(['partnership.application_submitted']);
    expect(w.db.all('notification')).toHaveLength(1);
    expect(w.mail.send).toHaveBeenCalledTimes(1);
  });

  it('refuses a second active application, even when submitted simultaneously', async () => {
    const w = makeWorld();
    const u = seedUser(w.db, 'a@x.test');
    const results = await Promise.allSettled(Array.from({ length: 5 }, () => w.partnership.submitApplication(u.id as string, 'x')));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    for (const r of results) if (r.status === 'rejected') expect(r.reason).toBeInstanceOf(ConflictException);
    expect(w.db.all('partnershipApplication')).toHaveLength(1);
  });

  it('a declined applicant may apply again', async () => {
    const { w, applicant, officer, app } = await setup();
    await w.partnership.reviewApplication(app.id, officer.id as string, 'DECLINED', 'Not now');
    await expect(w.partnership.submitApplication(applicant.id as string)).resolves.toMatchObject({ status: 'SUBMITTED' });
  });

  it('if the audit entry fails, no application exists and no email is sent', async () => {
    const w = makeWorld();
    const u = seedUser(w.db, 'a@x.test');
    w.db.failNext = auditDown();
    await expect(w.partnership.submitApplication(u.id as string)).rejects.toThrow('audit store unavailable');
    expect(w.db.all('partnershipApplication')).toHaveLength(0);
    expect(w.db.all('notification')).toHaveLength(0);
    expect(w.mail.send).not.toHaveBeenCalled();
  });
});

describe('partnership: review transitions', () => {
  it('approval creates exactly one partner, records reviewer, audit and notification, and emails after commit', async () => {
    const { w, applicant, officer, app } = await setup();
    const result = await w.partnership.reviewApplication(app.id, officer.id as string, 'APPROVED', 'Welcome');
    expect(result).toMatchObject({ status: 'APPROVED', reviewerId: officer.id });
    expect(application(w, app.id)).toMatchObject({ status: 'APPROVED', reviewerId: officer.id, reviewNotes: 'Welcome' });
    expect(w.db.all('partner')).toHaveLength(1);
    expect(w.db.all('partner')[0]).toMatchObject({ userId: applicant.id, applicationId: app.id, status: 'ACTIVE' });
    expect(auditActions(w)).toEqual(['partnership.application_approved']);
    expect(w.db.all('auditLog')[0]).toMatchObject({ actorId: officer.id, previousState: { status: 'SUBMITTED' }, newState: { status: 'APPROVED' } });
    expect(w.db.all('notification')).toHaveLength(1);
    expect(w.mail.send).toHaveBeenCalledTimes(1);
  });

  it('allowed non-final transitions do not create a partner', async () => {
    const { w, officer, app } = await setup();
    await w.partnership.reviewApplication(app.id, officer.id as string, 'UNDER_REVIEW');
    await w.partnership.reviewApplication(app.id, officer.id as string, 'REQUIRES_INFORMATION', 'Need your phone');
    await w.partnership.reviewApplication(app.id, officer.id as string, 'UNDER_REVIEW');
    expect(w.db.all('partner')).toHaveLength(0);
  });

  it('rejects invalid transitions and leaves everything untouched', async () => {
    const { w, officer, app } = await setup();
    await w.partnership.reviewApplication(app.id, officer.id as string, 'APPROVED');
    for (const to of ['DECLINED', 'UNDER_REVIEW', 'APPROVED'] as const) {
      await expect(w.partnership.reviewApplication(app.id, officer.id as string, to)).rejects.toThrow(ConflictException);
    }
    expect(application(w, app.id).status).toBe('APPROVED');
    expect(w.db.all('partner')).toHaveLength(1); // a duplicate approval creates no second partner
  });

  it('a declined application cannot later be approved', async () => {
    const { w, officer, app } = await setup();
    await w.partnership.reviewApplication(app.id, officer.id as string, 'DECLINED');
    await expect(w.partnership.reviewApplication(app.id, officer.id as string, 'APPROVED')).rejects.toThrow(ConflictException);
    expect(w.db.all('partner')).toHaveLength(0);
  });

  it('unknown applications are not found', async () => {
    const { w, officer } = await setup();
    await expect(w.partnership.reviewApplication('nope', officer.id as string, 'APPROVED')).rejects.toThrow(NotFoundException);
  });

  it('nobody can approve their own application', async () => {
    const { w, applicant, app } = await setup();
    await expect(w.partnership.reviewApplication(app.id, applicant.id as string, 'APPROVED')).rejects.toThrow(ForbiddenException);
    expect(application(w, app.id).status).toBe('SUBMITTED');
    expect(w.db.all('partner')).toHaveLength(0);
    expect(auditActions(w)).toHaveLength(0);
  });
});

describe('partnership: concurrency', () => {
  it('simultaneous approvals produce exactly one partner and one approval', async () => {
    const { w, officer, app } = await setup();
    const others = [seedUser(w.db, 'o2@x.test'), seedUser(w.db, 'o3@x.test'), seedUser(w.db, 'o4@x.test')];
    const results = await Promise.allSettled([officer, ...others].map((o) => w.partnership.reviewApplication(app.id, o.id as string, 'APPROVED')));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(w.db.all('partner')).toHaveLength(1);
    expect(auditActions(w)).toEqual(['partnership.application_approved']);
  });

  it('an approval racing a decline cannot leave a partner behind a declined application', async () => {
    const { w, officer, app } = await setup();
    const other = seedUser(w.db, 'o2@x.test');
    await Promise.allSettled([
      w.partnership.reviewApplication(app.id, officer.id as string, 'APPROVED'),
      w.partnership.reviewApplication(app.id, other.id as string, 'DECLINED'),
    ]);
    const status = application(w, app.id).status;
    expect(['APPROVED', 'DECLINED']).toContain(status);
    expect(w.db.all('partner')).toHaveLength(status === 'APPROVED' ? 1 : 0);
  });
});

describe('partnership: failures roll everything back and send nothing', () => {
  it('partner creation failure rolls back the approval, audit entry and notification', async () => {
    const { w, officer, app } = await setup();
    w.db.failNext = { model: 'partner', error: new Error('partner insert failed') };
    await expect(w.partnership.reviewApplication(app.id, officer.id as string, 'APPROVED')).rejects.toThrow('partner insert failed');
    expect(application(w, app.id)).toMatchObject({ status: 'SUBMITTED' });
    expect(application(w, app.id).reviewerId).toBeUndefined();
    expect(w.db.all('partner')).toHaveLength(0);
    expect(auditActions(w)).toHaveLength(0);
    expect(w.db.all('notification')).toHaveLength(0);
    expect(w.mail.send).not.toHaveBeenCalled();
  });

  it('mandatory audit failure rolls back the whole review, including the partner', async () => {
    const { w, officer, app } = await setup();
    w.db.failNext = auditDown();
    await expect(w.partnership.reviewApplication(app.id, officer.id as string, 'APPROVED')).rejects.toThrow('audit store unavailable');
    expect(application(w, app.id).status).toBe('SUBMITTED');
    expect(w.db.all('partner')).toHaveLength(0);
    expect(w.db.all('notification')).toHaveLength(0);
    expect(w.mail.send).not.toHaveBeenCalled();
    expect(w.db.stats.rolledBack).toBeGreaterThan(0);
    // and the operation succeeds on retry once audit works again
    await w.partnership.reviewApplication(app.id, officer.id as string, 'APPROVED');
    expect(w.db.all('partner')).toHaveLength(1);
  });

  it('an applicant who is already a partner cannot get a second partner record (uniqueness is enforced)', async () => {
    const { w, applicant, officer, app } = await setup();
    const earlier = w.db.seed('partnershipApplication', { applicantId: applicant.id, status: 'APPROVED' });
    w.db.seed('partner', { userId: applicant.id, applicationId: earlier.id });
    await expect(w.partnership.reviewApplication(app.id, officer.id as string, 'APPROVED')).rejects.toThrow(ConflictException);
    expect(application(w, app.id).status).toBe('SUBMITTED');
    expect(w.db.all('partner')).toHaveLength(1);
  });
});
