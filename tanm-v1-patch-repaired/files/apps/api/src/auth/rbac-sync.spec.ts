import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ALL_PERMISSIONS, ROLE_PERMISSIONS } from '../common/constants.js';

const seed = readFileSync(fileURLToPath(new URL('../../prisma/seed.mjs', import.meta.url)), 'utf8');

describe('RBAC definitions stay in sync with the seed', () => {
  it('seeds every permission key defined in constants.ts', () => {
    for (const key of ALL_PERMISSIONS) expect(seed, `missing permission ${key}`).toContain(`'${key}'`);
  });
  it('seeds every role defined in constants.ts', () => {
    for (const role of Object.keys(ROLE_PERMISSIONS)) expect(seed, `missing role ${role}`).toContain(`'${role}'`);
  });
  it('gives Super Admin every permission', () => {
    expect([...ROLE_PERMISSIONS['Super Admin']].sort()).toEqual([...ALL_PERMISSIONS].sort());
  });
  it('keeps financial verification away from content and event roles', () => {
    for (const role of ['Content Manager', 'Event Manager', 'Communications Manager', 'Partnership Officer']) {
      expect(ROLE_PERMISSIONS[role]).not.toContain('finance.verify_giving');
    }
  });
  it('only the Finance Officer (and Super Admin) can verify giving', () => {
    const holders = Object.entries(ROLE_PERMISSIONS).filter(([, p]) => p.includes('finance.verify_giving')).map(([r]) => r).sort();
    expect(holders).toEqual(['Finance Officer', 'Super Admin']);
  });
});
