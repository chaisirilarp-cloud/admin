import type { Prisma } from '@prisma/client';
import type { Tx } from '@/lib/db';
import type { Actor } from './actor';

/** แปลงค่าให้เก็บเป็น JSON ได้ (Decimal/Date/BigInt) */
export function toJson(v: unknown): Prisma.InputJsonValue | undefined {
  if (v === undefined || v === null) return undefined;
  return JSON.parse(
    JSON.stringify(v, (_k, val) => (typeof val === 'bigint' ? val.toString() : val)),
  ) as Prisma.InputJsonValue;
}

/** คืนเฉพาะฟิลด์ที่เปลี่ยนแปลง (ใช้เก็บ before/after ให้กระชับ) */
export function diff(before: Record<string, unknown>, after: Record<string, unknown>) {
  const b: Record<string, unknown> = {};
  const a: Record<string, unknown> = {};
  for (const k of Object.keys(after)) {
    if (k === 'updatedAt' || k === 'version') continue;
    const bv = JSON.stringify(before[k] ?? null);
    const av = JSON.stringify(after[k] ?? null);
    if (bv !== av) {
      b[k] = before[k] ?? null;
      a[k] = after[k] ?? null;
    }
  }
  return { before: b, after: a, changed: Object.keys(a) };
}

export async function writeAudit(
  tx: Tx,
  actor: Pick<Actor, 'id' | 'ip'> | null,
  e: { action: string; entityType: string; entityId?: string | number | null; summary?: string; before?: unknown; after?: unknown },
) {
  await tx.auditLog.create({
    data: {
      userId: actor?.id ?? null,
      ipAddress: actor?.ip ?? null,
      action: e.action,
      entityType: e.entityType,
      entityId: e.entityId == null ? null : String(e.entityId),
      summary: e.summary?.slice(0, 500),
      before: toJson(e.before),
      after: toJson(e.after),
    },
  });
}
