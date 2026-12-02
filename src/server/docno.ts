import type { Tx } from '@/lib/db';

/**
 * ออกเลขที่เอกสารแบบต่อเนื่อง เช่น TRF-2026-00001
 * ใช้ INSERT ... ON CONFLICT DO UPDATE ซึ่งล็อกแถวโดยอัตโนมัติ → ไม่ซ้ำแม้ใช้งานพร้อมกัน
 */
export async function nextDocNo(tx: Tx, prefix: string, year = new Date().getFullYear(), width = 5): Promise<string> {
  const key = `${prefix}-${year}`;
  const rows = await tx.$queryRaw<{ lastNo: number }[]>`
    INSERT INTO "doc_sequence" ("key", "lastNo") VALUES (${key}, 1)
    ON CONFLICT ("key") DO UPDATE SET "lastNo" = "doc_sequence"."lastNo" + 1
    RETURNING "lastNo"`;
  return `${key}-${String(rows[0].lastNo).padStart(width, '0')}`;
}
