import { createHash, randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';
import { prisma } from '@eventops/db';

/**
 * Minimal file storage. Files are written to STORAGE_DIR (default: <cwd>/.storage) under a random
 * key and registered in the `files` table. Swap this module for an S3/MinIO driver in production.
 */
const STORAGE_DIR = process.env.STORAGE_DIR || path.join(process.cwd(), '.storage');

export const ALLOWED_MIME: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
};
export const MAX_FILE_BYTES = 5 * 1024 * 1024;

export async function saveUpload(file: File, organizationId: string, uploadedBy: string) {
  const ext = ALLOWED_MIME[file.type];
  if (!ext) throw new Error('Format file harus PDF, JPG, atau PNG');
  if (file.size > MAX_FILE_BYTES) throw new Error('Ukuran file maksimal 5 MB');
  if (file.size === 0) throw new Error('File kosong');

  const buffer = Buffer.from(await file.arrayBuffer());
  const storageKey = `${organizationId}/${randomUUID()}.${ext}`;
  const target = path.join(STORAGE_DIR, storageKey);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, buffer);

  return prisma.file.create({
    data: {
      organizationId,
      storageKey,
      originalName: file.name.slice(0, 200),
      mimeType: file.type,
      sizeBytes: BigInt(file.size),
      sha256: createHash('sha256').update(buffer).digest('hex'),
      uploadedBy,
    },
  });
}

export async function readStoredFile(storageKey: string) {
  const resolved = path.resolve(STORAGE_DIR, storageKey);
  if (!resolved.startsWith(path.resolve(STORAGE_DIR) + path.sep)) throw new Error('NOT_FOUND');
  return fs.readFile(resolved);
}
