import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

export interface UploadedFileLike {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
  size: number;
}

export const ALLOWED_UPLOADS: Record<string, { kind: 'IMAGE' | 'AUDIO' | 'VIDEO' | 'DOCUMENT'; ext: string }> = {
  'image/jpeg': { kind: 'IMAGE', ext: 'jpg' },
  'image/png': { kind: 'IMAGE', ext: 'png' },
  'image/webp': { kind: 'IMAGE', ext: 'webp' },
  'audio/mpeg': { kind: 'AUDIO', ext: 'mp3' },
  'video/mp4': { kind: 'VIDEO', ext: 'mp4' },
  'application/pdf': { kind: 'DOCUMENT', ext: 'pdf' },
};

/** Verifies the file's leading bytes match its declared type (browsers can lie about mimetype). */
export function matchesMagicBytes(mime: string, b: Buffer): boolean {
  switch (mime) {
    case 'image/jpeg': return b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case 'image/png': return b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    case 'image/webp': return b.length > 12 && b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP';
    case 'application/pdf': return b.length > 4 && b.subarray(0, 5).toString('ascii') === '%PDF-';
    case 'audio/mpeg': return b.length > 3 && (b.subarray(0, 3).toString('ascii') === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0));
    case 'video/mp4': return b.length > 12 && b.subarray(4, 8).toString('ascii') === 'ftyp';
    default: return false;
  }
}

/**
 * Local-disk storage driver (development and single-server deployments).
 * The StorageService API is deliberately small so an S3-compatible driver can replace it later.
 */
@Injectable()
export class StorageService {
  private readonly root: string;
  constructor(config: ConfigService) {
    this.root = path.resolve(config.get<string>('UPLOAD_DIR') ?? './uploads');
  }

  validate(file: UploadedFileLike | undefined, maxBytes: number, allowedKinds: string[]) {
    if (!file) throw new BadRequestException('A file is required');
    const rule = ALLOWED_UPLOADS[file.mimetype];
    if (!rule || !allowedKinds.includes(rule.kind)) throw new BadRequestException('This file type is not allowed');
    if (file.size > maxBytes) throw new BadRequestException(`File is too large (max ${Math.round(maxBytes / 1024 / 1024)} MB)`);
    if (!matchesMagicBytes(file.mimetype, file.buffer)) throw new BadRequestException('File content does not match its type');
    return rule;
  }

  async save(file: UploadedFileLike, ext: string): Promise<string> {
    const key = `${new Date().getUTCFullYear()}/${randomUUID()}.${ext}`;
    const full = path.join(this.root, key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, file.buffer, { flag: 'wx' });
    return key;
  }

  async read(key: string): Promise<Buffer> {
    const full = path.resolve(this.root, key);
    if (!full.startsWith(this.root + path.sep)) throw new NotFoundException('File not found');
    try {
      return await readFile(full);
    } catch {
      throw new NotFoundException('File not found');
    }
  }

  async remove(key: string): Promise<void> {
    const full = path.resolve(this.root, key);
    if (full.startsWith(this.root + path.sep)) await unlink(full).catch(() => undefined);
  }
}
