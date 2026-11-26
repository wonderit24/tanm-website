import { describe, expect, it } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { ENTITIES } from './content.config.js';
import { diffFields, validateFields } from './content.validate.js';

const media = ENTITIES.media.fields;

describe('validateFields', () => {
  it('accepts valid input and trims strings', () => {
    const out = validateFields(media, { type: 'MESSAGE', title: '  Faith Talk  ' }, 'create');
    expect(out).toEqual({ type: 'MESSAGE', title: 'Faith Talk' });
  });
  it('rejects fields that are not whitelisted (cannot set status, id or timestamps)', () => {
    expect(() => validateFields(media, { type: 'MESSAGE', title: 'x', status: 'PUBLISHED' }, 'create')).toThrow(BadRequestException);
    expect(() => validateFields(media, { type: 'MESSAGE', title: 'x', createdById: 'someone' }, 'create')).toThrow(BadRequestException);
  });
  it('requires required fields on create but not on update', () => {
    expect(() => validateFields(media, { title: 'x' }, 'create')).toThrow(BadRequestException);
    expect(validateFields(media, { title: 'x' }, 'update')).toEqual({ title: 'x' });
  });
  it('rejects invalid enum values', () => {
    expect(() => validateFields(media, { type: 'MALWARE', title: 'x' }, 'create')).toThrow(BadRequestException);
  });
  it('rejects javascript: and data: URLs', () => {
    expect(() => validateFields(media, { type: 'VIDEO', title: 'x', externalUrl: 'javascript:alert(1)' }, 'create')).toThrow(BadRequestException);
    expect(() => validateFields(media, { type: 'VIDEO', title: 'x', externalUrl: 'data:text/html,<b>' }, 'create')).toThrow(BadRequestException);
    expect(validateFields(media, { type: 'VIDEO', title: 'x', externalUrl: 'https://youtu.be/abc' }, 'create').externalUrl).toBe('https://youtu.be/abc');
  });
  it('enforces length limits', () => {
    expect(() => validateFields(media, { type: 'VIDEO', title: 'a'.repeat(500) }, 'create')).toThrow(BadRequestException);
  });
  it('converts valid dates and rejects bad ones', () => {
    const ev = ENTITIES.events.fields;
    expect(validateFields(ev, { title: 'x', startsAt: '2026-12-01T10:00:00Z' }, 'create').startsAt).toBeInstanceOf(Date);
    expect(() => validateFields(ev, { title: 'x', startsAt: 'tomorrow-ish' }, 'create')).toThrow(BadRequestException);
  });
  it('rejects non-integer numbers for int fields', () => {
    expect(() => validateFields(ENTITIES.events.fields, { title: 'x', startsAt: '2026-12-01', capacity: 1.5 }, 'create')).toThrow(BadRequestException);
  });
});

describe('clearing optional fields', () => {
  it('sets nullable columns to null when cleared', () => {
    const out = validateFields(ENTITIES.events.fields, { title: 'x', startsAt: '2026-12-01', capacity: '', location: '' }, 'update');
    expect(out.capacity).toBeNull();
    expect(out.location).toBeNull();
  });
  it('never sends NULL for NOT NULL columns (plain ints, enums, JSON): the field is left unchanged', () => {
    const out = validateFields(ENTITIES.sections.fields, { pageKey: 'home', key: 'hero', sortOrder: '', data: '' }, 'update');
    expect('sortOrder' in out).toBe(false);
    expect('data' in out).toBe(false);
    const res = validateFields(ENTITIES.resources.fields, { title: 'x', type: 'DOCUMENT', access: '' }, 'update');
    expect('access' in res).toBe(false);
  });
});

describe('diffFields', () => {
  it('reports only changed fields and clips long strings', () => {
    const d = diffFields({ a: 1, b: 'x'.repeat(400) }, { a: 1, b: 'y'.repeat(400), c: 2 });
    expect(Object.keys(d).sort()).toEqual(['b', 'c']);
    expect(String((d.b as { from: string }).from).length).toBeLessThan(310);
  });
});
