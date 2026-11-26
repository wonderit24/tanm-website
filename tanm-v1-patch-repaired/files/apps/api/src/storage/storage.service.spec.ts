import { describe, expect, it } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { StorageService, matchesMagicBytes } from './storage.service.js';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20)]);
const PDF = Buffer.from('%PDF-1.7\n...');
const file = (mimetype: string, buffer: Buffer, size = buffer.length) => ({ mimetype, buffer, size, originalname: 'x' });
const storage = new StorageService({ get: () => undefined } as never);

describe('upload validation', () => {
  it('recognises genuine file signatures', () => {
    expect(matchesMagicBytes('image/png', PNG)).toBe(true);
    expect(matchesMagicBytes('application/pdf', PDF)).toBe(true);
    expect(matchesMagicBytes('image/jpeg', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0]))).toBe(true);
  });
  it('rejects content that does not match the declared type', () => {
    expect(matchesMagicBytes('image/png', PDF)).toBe(false);
    expect(matchesMagicBytes('application/pdf', PNG)).toBe(false);
    expect(matchesMagicBytes('image/jpeg', Buffer.from('<script>alert(1)</script>'))).toBe(false);
  });
  it('accepts a valid image', () => {
    expect(storage.validate(file('image/png', PNG), 1024, ['IMAGE']).kind).toBe('IMAGE');
  });
  it('rejects missing files, disallowed types, wrong kinds and oversize files', () => {
    expect(() => storage.validate(undefined, 1024, ['IMAGE'])).toThrow(BadRequestException);
    expect(() => storage.validate(file('text/html', Buffer.from('<b>')), 1024, ['IMAGE', 'DOCUMENT'])).toThrow(BadRequestException);
    expect(() => storage.validate(file('application/pdf', PDF), 1024, ['IMAGE'])).toThrow(BadRequestException);
    expect(() => storage.validate(file('image/png', PNG, 5000), 1024, ['IMAGE'])).toThrow(BadRequestException);
  });
  it('rejects a PDF-labelled file whose content is something else', () => {
    expect(() => storage.validate(file('application/pdf', Buffer.from('MZ-executable')), 1024, ['DOCUMENT'])).toThrow(BadRequestException);
  });
});

describe('storage path safety', () => {
  it('refuses to read outside the upload directory', async () => {
    await expect(storage.read('../../etc/passwd')).rejects.toThrow();
  });
});
