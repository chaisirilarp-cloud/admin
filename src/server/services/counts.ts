import type { AssetStatus, CountResult } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { calcDepreciation } from '@/lib/depreciation';
import { type Actor, assertCan } from '../actor';
import { writeAudit } from '../audit';
import { nextDocNo } from '../docno';
import { saveAttachment, saveAttachments } from '../attachments';

/** สถานะที่ถือว่า "อยู่ในทะเบียน" และควรพบในการนับ */
export const ON_BOOK: AssetStatus[] = ['ACTIVE', 'UNDER_REPAIR', 'IN_TRANSFER', 'PENDING_DISPOSAL', 'LOST'];

export const countHeaderSchema = z.object({
  roundName: z.string().trim().min(1, 'กรุณาระบุชื่อรอบการนับ').max(100),
  fiscalYear: z.coerce.number().int().min(2000).max(2600),
  locationId: z.coerce.number().int().positive({ message: 'กรุณาเลือกที่ตั้ง' }),
  countDate: z.coerce.date(),
  remark: z.preprocess((v) => (v === '' ? null : v), z.string().max(2000).nullable().optional()),
});

export async function createCount(actor: Actor, raw: unknown, files: File[] = []) {
  assertCan(actor, 'count.manage');
  const d = countHeaderSchema.parse(raw);
  return prisma.$transaction(async (tx) => {
    const loc = await tx.location.findUnique({ where: { id: d.locationId } });
    if (!loc?.isActive) throw new AppError('ที่ตั้งไม่ถูกต้อง');
    const open = await tx.physicalCountHeader.findFirst({ where: { locationId: d.locationId, status: 'OPEN' } });
    if (open) throw new AppError(`ที่ตั้งนี้มีรอบการนับที่ยังเปิดอยู่ (${open.docNo}) กรุณาปิดรอบก่อน`);
    const docNo = await nextDocNo(tx, 'CNT', d.fiscalYear);
    const h = await tx.physicalCountHeader.create({ data: { ...d, remark: d.remark ?? null, docNo, createdById: actor.id } });
    // snapshot รายการตามทะเบียน ณ วันที่เปิดรอบ
    const assets = await tx.asset.findMany({ where: { locationId: d.locationId, status: { in: ON_BOOK } }, select: { id: true } });
    if (assets.length) {
      await tx.physicalCountDetail.createMany({ data: assets.map((a) => ({ headerId: h.id, assetId: a.id, expected: true, bookLocationId: d.locationId })) });
    }
    await saveAttachments(tx, actor, 'COUNT', h.id, files);
    await writeAudit(tx, actor, { action: 'CREATE', entityType: 'PhysicalCount', entityId: h.id, summary: `เปิดรอบการนับ ${docNo} ที่ ${loc.name} (${assets.length} รายการ)`, after: h });
    return h;
  });
}

const RESULTS: CountResult[] = ['FOUND', 'FOUND_DAMAGED', 'NOT_FOUND'];

/** สแกน/ค้นหาด้วยเลขที่สินทรัพย์ หมายเลขครุภัณฑ์ หรือซีเรียล */
export async function scanAsset(
  actor: Actor, headerId: number,
  input: { code: string; result?: CountResult; position?: string | null; remark?: string | null },
  image?: File | null,
) {
  assertCan(actor, 'count.scan');
  const code = input.code?.trim();
  if (!code) throw new AppError('กรุณาระบุรหัสสินทรัพย์');
  const result: CountResult = input.result && RESULTS.includes(input.result) ? input.result : 'FOUND';
  return prisma.$transaction(async (tx) => {
    const h = await tx.physicalCountHeader.findUnique({ where: { id: headerId } });
    if (!h) throw new AppError('ไม่พบรอบการนับ');
    if (h.status !== 'OPEN') throw new AppError('รอบการนับนี้ปิดแล้ว');
    const asset = await tx.asset.findFirst({ where: { OR: [{ assetNo: code }, { inventoryNo: code }, { serialNo: code }] } });
    if (!asset) throw new AppError(`ไม่พบสินทรัพย์รหัส "${code}" ในทะเบียน`);
    if (!ON_BOOK.includes(asset.status)) throw new AppError(`สินทรัพย์ ${asset.assetNo} ไม่อยู่ในทะเบียนที่ใช้งาน (สถานะ: ${asset.status})`);

    let detail = await tx.physicalCountDetail.findUnique({ where: { headerId_assetId: { headerId, assetId: asset.id } } });
    const finalResult: CountResult = detail?.expected === false || (!detail && asset.locationId !== h.locationId) ? 'WRONG_LOCATION' : result;
    const data = { result: finalResult, scannedAt: new Date(), scannedById: actor.id, position: input.position || null, remark: input.remark || null };
    if (detail) detail = await tx.physicalCountDetail.update({ where: { id: detail.id }, data });
    else detail = await tx.physicalCountDetail.create({ data: { headerId, assetId: asset.id, expected: false, bookLocationId: asset.locationId, ...data } });
    if (image) {
      const img = await saveAttachment(tx, actor, 'COUNT_DETAIL', detail.id, image);
      await tx.physicalCountDetail.update({ where: { id: detail.id }, data: { imageAttachmentId: img.id } });
    }
    await writeAudit(tx, actor, { action: 'COUNT_SCAN', entityType: 'PhysicalCount', entityId: headerId, summary: `${h.docNo}: ${asset.assetNo} → ${finalResult}`, after: data });
    return { asset, detail };
  });
}

export async function setDetailResult(actor: Actor, detailId: number, result: CountResult, remark?: string | null) {
  assertCan(actor, 'count.scan');
  if (!RESULTS.includes(result)) throw new AppError('ผลการนับไม่ถูกต้อง');
  return prisma.$transaction(async (tx) => {
    const d = await tx.physicalCountDetail.findUnique({ where: { id: detailId }, include: { header: true, asset: true } });
    if (!d) throw new AppError('ไม่พบรายการ');
    if (d.header.status !== 'OPEN') throw new AppError('รอบการนับนี้ปิดแล้ว');
    if (!d.expected && result === 'NOT_FOUND') throw new AppError('รายการที่พบผิดที่ตั้งไม่สามารถระบุเป็น "ไม่พบ" ได้');
    const r = d.expected ? result : 'WRONG_LOCATION';
    await tx.physicalCountDetail.update({ where: { id: d.id }, data: { result: r, remark: remark || d.remark, scannedAt: new Date(), scannedById: actor.id } });
    await writeAudit(tx, actor, { action: 'COUNT_RESULT', entityType: 'PhysicalCount', entityId: d.headerId, summary: `${d.header.docNo}: ${d.asset.assetNo} ${d.result} → ${r}`, before: { result: d.result }, after: { result: r, remark } });
  });
}

/** สรุปกระทบยอด: ทะเบียน vs นับจริง */
export async function reconcile(headerId: number) {
  const h = await prisma.physicalCountHeader.findUnique({
    where: { id: headerId },
    include: {
      location: true, createdBy: { select: { fullName: true } },
      details: { include: { asset: { include: { depMethod: true, department: true, location: true } }, scannedBy: { select: { fullName: true } } }, orderBy: { asset: { assetNo: 'asc' } } },
    },
  });
  if (!h) return null;
  const by = (r: CountResult) => h.details.filter((d) => d.result === r);
  const nbv = (d: (typeof h.details)[number]) =>
    calcDepreciation({ cost: Number(d.asset.cost), salvageValue: Number(d.asset.salvageValue), usefulLifeMonths: d.asset.usefulLifeMonths, acquisitionDate: d.asset.acquisitionDate, methodCode: d.asset.depMethod.code }, h.countDate).bookValue;
  const expected = h.details.filter((d) => d.expected);
  const summary = {
    bookCount: expected.length,
    bookCost: expected.reduce((s, d) => s + Number(d.asset.cost), 0),
    found: by('FOUND').length,
    damaged: by('FOUND_DAMAGED').length,
    notFound: by('NOT_FOUND').length,
    pending: by('PENDING').length,
    wrongLocation: by('WRONG_LOCATION').length,
    notFoundNbv: by('NOT_FOUND').reduce((s, d) => s + nbv(d), 0),
  };
  const physicalCount = summary.found + summary.damaged + summary.wrongLocation;
  return { header: h, summary: { ...summary, physicalCount, variance: physicalCount - summary.bookCount, progress: summary.bookCount ? Math.round(((summary.bookCount - summary.pending) / summary.bookCount) * 100) : 100 } };
}

export const closeSchema = z.object({
  markNotFoundAsLost: z.preprocess((v) => v === 'on' || v === true || v === 'true', z.boolean()),
  relocateWrongLocation: z.preprocess((v) => v === 'on' || v === true || v === 'true', z.boolean()),
  markDamagedAsRepair: z.preprocess((v) => v === 'on' || v === true || v === 'true', z.boolean()),
  remark: z.string().optional().nullable(),
});

/** ปิดรอบ: รายการที่ยังไม่นับ = ไม่พบ, และปรับปรุงทะเบียนตามตัวเลือก */
export async function closeCount(actor: Actor, headerId: number, raw: unknown) {
  assertCan(actor, 'count.manage');
  const o = closeSchema.parse(raw);
  return prisma.$transaction(async (tx) => {
    const h = await tx.physicalCountHeader.findUnique({ where: { id: headerId } });
    if (!h) throw new AppError('ไม่พบรอบการนับ');
    const ok = await tx.physicalCountHeader.updateMany({ where: { id: h.id, status: 'OPEN' }, data: { status: 'CLOSED', closedAt: new Date(), remark: o.remark ? `${h.remark ?? ''}\n[ปิดรอบ] ${o.remark}`.trim() : h.remark } });
    if (ok.count !== 1) throw new AppError('รอบการนับนี้ปิดไปแล้ว');
    await tx.physicalCountDetail.updateMany({ where: { headerId, result: 'PENDING' }, data: { result: 'NOT_FOUND' } });
    const details = await tx.physicalCountDetail.findMany({ where: { headerId }, include: { asset: true } });
    const adjustments: string[] = [];

    for (const d of details) {
      const a = d.asset;
      const move = async (toStatus: AssetStatus, extra: Record<string, unknown>, remark: string) => {
        const res = await tx.asset.updateMany({ where: { id: a.id, status: a.status, version: a.version }, data: { status: toStatus, ...extra, version: { increment: 1 } } });
        if (res.count !== 1) return; // สินทรัพย์ถูกเปลี่ยนระหว่างนับ ข้ามไป
        await tx.assetMovement.create({
          data: {
            assetId: a.id, movementType: 'COUNT_ADJUST', refDocType: 'PHYSICAL_COUNT', refDocNo: h.docNo, fromStatus: a.status, toStatus,
            fromLocationId: 'locationId' in extra ? a.locationId : null, toLocationId: 'locationId' in extra ? (extra.locationId as number) : null,
            remark, createdById: actor.id,
          },
        });
        adjustments.push(`${a.assetNo}: ${remark}`);
      };
      if (o.markNotFoundAsLost && d.result === 'NOT_FOUND' && ['ACTIVE', 'UNDER_REPAIR'].includes(a.status)) await move('LOST', {}, 'ไม่พบจากการนับ → สูญหาย');
      if (['FOUND', 'FOUND_DAMAGED', 'WRONG_LOCATION'].includes(d.result) && a.status === 'LOST') await move('ACTIVE', {}, 'พบจากการนับ → กลับมาใช้งาน');
      if (o.markDamagedAsRepair && d.result === 'FOUND_DAMAGED' && a.status === 'ACTIVE') await move('UNDER_REPAIR', {}, 'พบชำรุด → ซ่อมแซม');
      if (o.relocateWrongLocation && d.result === 'WRONG_LOCATION' && a.locationId !== h.locationId) {
        const fresh = await tx.asset.findUniqueOrThrow({ where: { id: a.id } });
        if (fresh.status !== 'ACTIVE') continue;
        const res = await tx.asset.updateMany({ where: { id: a.id, version: fresh.version, status: 'ACTIVE' }, data: { locationId: h.locationId, version: { increment: 1 } } });
        if (res.count === 1) {
          await tx.assetMovement.create({ data: { assetId: a.id, movementType: 'COUNT_ADJUST', refDocType: 'PHYSICAL_COUNT', refDocNo: h.docNo, fromStatus: 'ACTIVE', toStatus: 'ACTIVE', fromLocationId: a.locationId, toLocationId: h.locationId, remark: 'ปรับที่ตั้งตามผลการนับ', createdById: actor.id } });
          adjustments.push(`${a.assetNo}: ปรับที่ตั้งตามผลการนับ`);
        }
      }
    }
    await writeAudit(tx, actor, { action: 'CLOSE', entityType: 'PhysicalCount', entityId: h.id, summary: `ปิดรอบการนับ ${h.docNo} ปรับปรุง ${adjustments.length} รายการ`, after: { options: o, adjustments } });
    return adjustments;
  });
}

export async function cancelCount(actor: Actor, headerId: number) {
  assertCan(actor, 'count.manage');
  return prisma.$transaction(async (tx) => {
    const res = await tx.physicalCountHeader.updateMany({ where: { id: headerId, status: 'OPEN' }, data: { status: 'CANCELLED', closedAt: new Date() } });
    if (res.count !== 1) throw new AppError('ยกเลิกได้เฉพาะรอบที่เปิดอยู่');
    await writeAudit(tx, actor, { action: 'CANCEL', entityType: 'PhysicalCount', entityId: headerId, summary: 'ยกเลิกรอบการนับ' });
  });
}
