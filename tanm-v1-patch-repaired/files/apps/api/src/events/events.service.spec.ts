import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { EventsService, assertCanRegister } from './events.service.js';

const now = new Date('2026-06-01T10:00:00Z');
const open = {
  status: 'REGISTRATION_OPEN', registrationEnabled: true, registrationDeadline: null as Date | null,
  startsAt: new Date('2026-07-01T10:00:00Z'), endsAt: null as Date | null,
};

describe('assertCanRegister', () => {
  it('allows registration on an open event with room', () => {
    expect(() => assertCanRegister(open, 5, 10, now)).not.toThrow();
    expect(() => assertCanRegister(open, 5, null, now)).not.toThrow();
  });
  it('rejects when registration is not open or not enabled', () => {
    expect(() => assertCanRegister({ ...open, status: 'PUBLISHED' }, 0, null, now)).toThrow(BadRequestException);
    expect(() => assertCanRegister({ ...open, registrationEnabled: false }, 0, null, now)).toThrow(BadRequestException);
  });
  it('rejects after the deadline', () => {
    expect(() => assertCanRegister({ ...open, registrationDeadline: new Date('2026-05-31T00:00:00Z') }, 0, null, now)).toThrow(BadRequestException);
  });
  it('rejects when the event is full', () => {
    expect(() => assertCanRegister(open, 10, 10, now)).toThrow(ConflictException);
  });
  it('rejects events that already happened', () => {
    expect(() => assertCanRegister({ ...open, startsAt: new Date('2026-05-01T10:00:00Z') }, 0, null, now)).toThrow(BadRequestException);
  });
});

describe('EventsService.remindRegistrants', () => {
  function setup(event: Record<string, unknown> | null, regs: { userId: string }[] = []) {
    const prisma = {
      event: { findUnique: vi.fn().mockResolvedValue(event) },
      eventRegistration: { findMany: vi.fn().mockResolvedValue(regs) },
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const notifications = { notify: vi.fn().mockResolvedValue(undefined) };
    return { svc: new EventsService(prisma as never, audit as never, notifications as never), notifications, audit };
  }
  const future = new Date(Date.now() + 86_400_000);

  it('notifies every registered attendee and audits the send', async () => {
    const { svc, notifications, audit } = setup({ id: 'e1', title: 'Camp', slug: 'camp', status: 'REGISTRATION_OPEN', startsAt: future, location: null }, [{ userId: 'a' }, { userId: 'b' }]);
    const res = await svc.remindRegistrants('mgr', 'e1');
    expect(res.recipients).toBe(2);
    expect(notifications.notify).toHaveBeenCalledTimes(2);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'event.reminder_sent' }));
  });
  it('refuses reminders for past or unpublished events', async () => {
    await expect(setup({ id: 'e1', title: 'x', slug: 'x', status: 'PUBLISHED', startsAt: new Date(0) }).svc.remindRegistrants('m', 'e1')).rejects.toThrow(BadRequestException);
    await expect(setup({ id: 'e1', title: 'x', slug: 'x', status: 'DRAFT', startsAt: future }).svc.remindRegistrants('m', 'e1')).rejects.toThrow(BadRequestException);
  });
});

describe('EventsService.exportCsv', () => {
  it('neutralises spreadsheet formula injection in exported names and emails', async () => {
    const regs = [{ status: 'REGISTERED', createdAt: new Date('2026-01-01T00:00:00Z'), user: { firstName: '=HYPERLINK("http://evil","x")', lastName: '+cmd', email: '@a.test', phone: '-1' } }];
    const prisma = { eventRegistration: { findMany: vi.fn().mockResolvedValue(regs) } };
    const csv = await new EventsService(prisma as never, {} as never, {} as never).exportCsv('e1');
    const row = csv.split('\n')[1];
    expect(row).toContain('"\'=HYPERLINK(""http://evil"",""x"")"');
    expect(row).toContain('"\'+cmd"');
    expect(row).toContain('"\'@a.test"');
    expect(row).toContain('"\'-1"');
  });
});
