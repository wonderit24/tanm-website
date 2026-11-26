import { BadRequestException } from '@nestjs/common';
import type { FieldDef } from './content.config.js';

const URL_OK = /^(https?:\/\/[^\s]+|\/[^\s]*)$/i;

/**
 * Validates and normalises user input against an entity's declared fields.
 * Unknown fields are rejected so clients cannot write protected columns (status, ids, timestamps).
 */
export function validateFields(
  fields: Record<string, FieldDef>,
  input: Record<string, unknown>,
  mode: 'create' | 'update',
): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new BadRequestException('Invalid request body');
  const out: Record<string, unknown> = {};
  const errors: string[] = [];

  for (const key of Object.keys(input)) {
    if (!(key in fields)) errors.push(`Unknown field "${key}"`);
  }

  for (const [name, def] of Object.entries(fields)) {
    const present = Object.prototype.hasOwnProperty.call(input, name);
    const raw = input[name];
    const required = 'required' in def && def.required;

    if (!present) {
      if (mode === 'create' && required) errors.push(`"${name}" is required`);
      continue;
    }
    const empty = raw === null || raw === undefined || raw === '';
    if (empty) {
      if (required) errors.push(`"${name}" is required`);
      else if (def.type === 'bool') out[name] = false;
      // Clearing is only meaningful for nullable columns. For enums, plain ints and JSON the field is
      // simply left unchanged (DB default / existing value) so we never send NULL to a NOT NULL column.
      else if (def.type === 'enum' || def.type === 'json' || (def.type === 'int' && !def.nullable)) continue;
      else out[name] = null;
      continue;
    }

    switch (def.type) {
      case 'string':
      case 'text': {
        if (typeof raw !== 'string') { errors.push(`"${name}" must be text`); break; }
        const v = raw.trim();
        const max = def.max ?? (def.type === 'text' ? 50_000 : 200);
        if (!v && required) errors.push(`"${name}" is required`);
        else if (v.length > max) errors.push(`"${name}" must be at most ${max} characters`);
        else out[name] = v || null;
        break;
      }
      case 'url':
        if (typeof raw !== 'string' || !URL_OK.test(raw.trim()) || raw.length > 500) errors.push(`"${name}" must be an http(s) URL or a site path`);
        else out[name] = raw.trim();
        break;
      case 'int':
        if (typeof raw !== 'number' || !Number.isInteger(raw)) errors.push(`"${name}" must be a whole number`);
        else if ((def.min !== undefined && raw < def.min) || (def.max !== undefined && raw > def.max)) errors.push(`"${name}" is out of range`);
        else out[name] = raw;
        break;
      case 'bool':
        if (typeof raw !== 'boolean') errors.push(`"${name}" must be true or false`);
        else out[name] = raw;
        break;
      case 'date': {
        const d = new Date(String(raw));
        if (Number.isNaN(d.getTime())) errors.push(`"${name}" must be a valid date`);
        else out[name] = d;
        break;
      }
      case 'json':
        if (typeof raw !== 'object' || JSON.stringify(raw).length > 20_000) errors.push(`"${name}" must be a JSON object under 20KB`);
        else out[name] = raw;
        break;
      case 'enum':
        if (typeof raw !== 'string' || !def.values.includes(raw)) errors.push(`"${name}" must be one of: ${def.values.join(', ')}`);
        else out[name] = raw;
        break;
      case 'ref':
        if (typeof raw !== 'string' || raw.length > 40) errors.push(`"${name}" must be an id`);
        else out[name] = raw;
        break;
    }
  }
  if (errors.length) throw new BadRequestException(errors);
  return out;
}

/** Compact before/after diff for the audit log (long strings are truncated). */
export function diffFields(before: Record<string, unknown>, after: Record<string, unknown>) {
  const clip = (v: unknown) => (typeof v === 'string' && v.length > 300 ? `${v.slice(0, 300)}\u2026` : v);
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  for (const key of Object.keys(after)) {
    const a = before[key] instanceof Date ? (before[key] as Date).toISOString() : before[key];
    const b = after[key] instanceof Date ? (after[key] as Date).toISOString() : after[key];
    if (JSON.stringify(a) !== JSON.stringify(b)) changes[key] = { from: clip(a), to: clip(b) };
  }
  return changes;
}
