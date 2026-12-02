import { createHash, randomUUID } from 'node:crypto';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Tx } from '@/lib/db';
import { AppError } from '@/lib/errors';
import type { Actor } from './actor';
import { writeAudit } from './audit';

export const ENTITY_TYPES = ['ASSET', 'TRANSFER', 'DISPOSAL', 'COUNT', 'COUNT_DETAIL'] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];

const ALLOWED = new Set([
  'image/jpeg', 'image/png', 'image/gif', 'image/webp',
  'application/pdf', 'text/plain', 'text/csv',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/zip',
]);

export const uploadDir = () => path.resolve(process.env.UPLOAD_DIR || './uploads');
const maxBytes = () => Number(process.env.MAX_UPLOAD_MB || 20) * 1024 * 1024;

/** ดึงไฟล์ที่ไม่ว่างจาก FormData */
export function filesFrom(fd: FormData, field = 'files'): File[] {
  return fd.getAll(field).filter((f): f is File => typeof f === 'object' && f !== null && 'size' in f && (f as File).size > 0);
}

export async function saveAttachment(tx: Tx, actor: Actor, entityType: EntityType, entityId: number, file: File) {
  if (file.size > maxBytes()) throw new AppError(`ไฟล์ ${file.name} มีขนาดเกิน ${process.env.MAX_UPLOAD_MB || 20} MB`);
  const mime = file.type || 'application/octet-stream';
  if (!ALLOWED.has(mime)) throw new AppError(`ไม่รองรับไฟล์ประเภท ${mime} (${file.name})`);
  const buf = Buffer.from(await file.arrayBuffer());
  const sha256 = createHash('sha256').update(buf).digest('hex');
  const ext = path.extname(file.name).replace(/[^.\w]/g, '').slice(0, 10);
  const storedName = `${randomUUID()}${ext}`;
  await mkdir(uploadDir(), { recursive: true });
  await writeFile(path.join(uploadDir(), storedName), buf);
  const att = await tx.attachment.create({
    data: { entityType, entityId, fileName: file.name.slice(0, 300), storedName, mimeType: mime, sizeBytes: file.size, sha256, uploadedById: actor.id },
  });
  await writeAudit(tx, actor, {
    action: 'UPLOAD', entityType: 'Attachment', entityId: att.id,
    summary: `แนบไฟล์ ${file.name} ให้ ${entityType}#${entityId}`,
    after: { entityType, entityId, fileName: att.fileName, sizeBytes: att.sizeBytes, sha256 },
  });
  return att;
}

export async function saveAttachments(tx: Tx, actor: Actor, entityType: EntityType, entityId: number, files: File[]) {
  const out = [];
  for (const f of files) out.push(await saveAttachment(tx, actor, entityType, entityId, f));
  return out;
}

export async function readAttachmentFile(storedName: string) {
  if (!/^[\w-]+(\.\w+)?$/.test(storedName)) throw new AppError('ชื่อไฟล์ไม่ถูกต้อง');
  return readFile(path.join(uploadDir(), storedName));
}
