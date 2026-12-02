import { z } from 'zod';
import { prisma, type Tx } from '@/lib/db';
import { AppError, ForbiddenError } from '@/lib/errors';
import { type Actor, assertCan } from '../actor';
import { writeAudit } from '../audit';
import { nextDocNo } from '../docno';
import { getSteps, firstStepNo, nextStepNo, assertEligible, recordApproval } from '../approval';
import { saveAttachments } from '../attachments';

const optId = z.preprocess((v) => (v === '' || v == null ? null : v), z.coerce.number().int().positive().nullable().optional());

export const transferSchema = z.object({
  assetId: z.coerce.number().int().positive(),
  toDepartmentId: z.coerce.number().int().positive({ message: 'กรุณาเลือกแผนกปลายทาง' }),
  toCostCenterId: z.coerce.number().int().positive({ message: 'กรุณาเลือกศูนย์ต้นทุนปลายทาง' }),
  toLocationId: z.coerce.number().int().positive({ message: 'กรุณาเลือกที่ตั้งปลายทาง' }),
  toCustodianId: optId,
  effectiveDate: z.coerce.date(),
  reason: z.string().trim().min(3, 'กรุณาระบุเหตุผลการโอนย้าย').max(2000),
});

export async function createTransfer(actor: Actor, raw: unknown, files: File[] = []) {
  assertCan(actor, 'transfer.create');
  const d = transferSchema.parse(raw);
  return prisma.$transaction(async (tx) => {
    const a = await tx.asset.findUnique({ where: { id: d.assetId } });
    if (!a) throw new AppError('ไม่พบสินทรัพย์');
    if (!['ACTIVE', 'UNDER_REPAIR'].includes(a.status)) throw new AppError(`สินทรัพย์สถานะนี้โอนย้ายไม่ได้ (ต้องเป็น "ใช้งาน" หรือ "ซ่อมแซม")`);
    const [dept, cc, loc, cust] = await Promise.all([
      tx.department.findUnique({ where: { id: d.toDepartmentId } }),
      tx.costCenter.findUnique({ where: { id: d.toCostCenterId } }),
      tx.location.findUnique({ where: { id: d.toLocationId } }),
      d.toCustodianId ? tx.user.findUnique({ where: { id: d.toCustodianId } }) : null,
    ]);
    if (!dept?.isActive || !cc?.isActive || !loc?.isActive) throw new AppError('ข้อมูลปลายทางไม่ถูกต้องหรือถูกปิดใช้งาน');
    if (cc.departmentId && cc.departmentId !== d.toDepartmentId) throw new AppError(`ศูนย์ต้นทุน ${cc.code} ไม่ได้สังกัดแผนกปลายทาง`);
    if (d.toCustodianId && !cust?.isActive) throw new AppError('ผู้ดูแลปลายทางไม่ถูกต้อง');
    const same =
      a.departmentId === d.toDepartmentId && a.costCenterId === d.toCostCenterId && a.locationId === d.toLocationId && (a.custodianId ?? null) === (d.toCustodianId ?? null);
    if (same) throw new AppError('ปลายทางเหมือนต้นทางทุกประการ ไม่มีอะไรต้องโอนย้าย');

    // ล็อกสินทรัพย์: เปลี่ยนสถานะเป็นระหว่างโอนย้าย (conditional update กันการทำรายการซ้อน)
    const lock = await tx.asset.updateMany({
      where: { id: a.id, status: a.status, version: a.version },
      data: { status: 'IN_TRANSFER', statusBeforeLock: a.status, version: { increment: 1 } },
    });
    if (lock.count !== 1) throw new AppError('สินทรัพย์ถูกทำรายการโดยผู้อื่นพร้อมกัน กรุณาลองใหม่');

    const docNo = await nextDocNo(tx, 'TRF');
    const steps = await getSteps(tx, 'ASSET_TRANSFER', Number(a.cost));
    const first = firstStepNo(steps);
    const t = await tx.assetTransfer.create({
      data: {
        docNo, assetId: a.id, requestedById: actor.id, effectiveDate: d.effectiveDate,
        fromDepartmentId: a.departmentId, fromCostCenterId: a.costCenterId, fromLocationId: a.locationId, fromCustodianId: a.custodianId,
        toDepartmentId: d.toDepartmentId, toCostCenterId: d.toCostCenterId, toLocationId: d.toLocationId, toCustodianId: d.toCustodianId ?? null,
        reason: d.reason, currentStep: first ?? 0,
      },
    });
    await recordApproval(tx, actor, { docType: 'ASSET_TRANSFER', docId: t.id, docNo, stepNo: 0, stepName: 'ผู้ร้องขอ', action: 'SUBMIT' });
    await saveAttachments(tx, actor, 'TRANSFER', t.id, files);
    await tx.assetMovement.create({
      data: { assetId: a.id, movementType: 'STATUS_CHANGE', refDocType: 'ASSET_TRANSFER', refDocNo: docNo, fromStatus: a.status, toStatus: 'IN_TRANSFER', remark: 'ส่งคำขอโอนย้าย', createdById: actor.id },
    });
    await writeAudit(tx, actor, { action: 'CREATE', entityType: 'AssetTransfer', entityId: t.id, summary: `สร้างคำขอโอนย้าย ${docNo} สำหรับ ${a.assetNo}`, after: t });
    if (!first) await completeTransfer(tx, actor, t.id);
    return t;
  });
}

async function completeTransfer(tx: Tx, actor: Actor, transferId: number) {
  const t = await tx.assetTransfer.update({ where: { id: transferId }, data: { status: 'APPROVED', completedAt: new Date() }, include: { asset: true } });
  const a = t.asset;
  const restore = a.statusBeforeLock ?? 'ACTIVE';
  await tx.asset.update({
    where: { id: a.id },
    data: {
      departmentId: t.toDepartmentId, costCenterId: t.toCostCenterId, locationId: t.toLocationId, custodianId: t.toCustodianId,
      status: restore, statusBeforeLock: null, version: { increment: 1 },
    },
  });
  await tx.assetMovement.create({
    data: {
      assetId: a.id, movementType: 'TRANSFER', refDocType: 'ASSET_TRANSFER', refDocNo: t.docNo, movementDate: new Date(),
      fromStatus: 'IN_TRANSFER', toStatus: restore,
      fromDepartmentId: t.fromDepartmentId, toDepartmentId: t.toDepartmentId,
      fromLocationId: t.fromLocationId, toLocationId: t.toLocationId,
      fromCostCenterId: t.fromCostCenterId, toCostCenterId: t.toCostCenterId,
      fromCustodianId: t.fromCustodianId, toCustodianId: t.toCustodianId,
      remark: t.reason, createdById: actor.id,
    },
  });
  await writeAudit(tx, actor, {
    action: 'TRANSFER_POSTED', entityType: 'Asset', entityId: a.id, summary: `โอนย้าย ${a.assetNo} ตามเอกสาร ${t.docNo} เสร็จสมบูรณ์`,
    before: { departmentId: t.fromDepartmentId, costCenterId: t.fromCostCenterId, locationId: t.fromLocationId, custodianId: t.fromCustodianId },
    after: { departmentId: t.toDepartmentId, costCenterId: t.toCostCenterId, locationId: t.toLocationId, custodianId: t.toCustodianId },
  });
}

async function unlockAsset(tx: Tx, actor: Actor, assetId: number, docNo: string, docType: 'ASSET_TRANSFER' | 'ASSET_DISPOSAL', reason: string) {
  const a = await tx.asset.findUniqueOrThrow({ where: { id: assetId } });
  const restore = a.statusBeforeLock ?? 'ACTIVE';
  await tx.asset.update({ where: { id: a.id }, data: { status: restore, statusBeforeLock: null, version: { increment: 1 } } });
  await tx.assetMovement.create({ data: { assetId: a.id, movementType: 'STATUS_CHANGE', refDocType: docType, refDocNo: docNo, fromStatus: a.status, toStatus: restore, remark: reason, createdById: actor.id } });
}
export { unlockAsset };

export async function actOnTransfer(actor: Actor, transferId: number, action: 'APPROVE' | 'REJECT', comment?: string) {
  if (action === 'REJECT' && !comment?.trim()) throw new AppError('กรุณาระบุเหตุผลที่ไม่อนุมัติ');
  return prisma.$transaction(async (tx) => {
    const t = await tx.assetTransfer.findUnique({ where: { id: transferId }, include: { asset: true } });
    if (!t) throw new AppError('ไม่พบเอกสารโอนย้าย');
    if (t.status !== 'PENDING') throw new AppError('เอกสารนี้ไม่อยู่ในสถานะรออนุมัติ');
    const steps = await getSteps(tx, 'ASSET_TRANSFER', Number(t.asset.cost));
    const step = assertEligible(actor, steps, t.currentStep, {
      requesterId: t.requestedById, assetDepartmentId: t.fromDepartmentId, destDepartmentId: t.toDepartmentId, amount: Number(t.asset.cost),
    });
    const next = action === 'APPROVE' ? nextStepNo(steps, t.currentStep) : null;
    const res = await tx.assetTransfer.updateMany({
      where: { id: t.id, status: 'PENDING', currentStep: t.currentStep },
      data: action === 'REJECT' ? { status: 'REJECTED', completedAt: new Date() } : next ? { currentStep: next } : { updatedAt: new Date() },
    });
    if (res.count !== 1) throw new AppError('เอกสารถูกดำเนินการโดยผู้อื่นแล้ว กรุณารีเฟรช');
    await recordApproval(tx, actor, { docType: 'ASSET_TRANSFER', docId: t.id, docNo: t.docNo, stepNo: step.stepNo, stepName: step.stepName, action, comment });
    if (action === 'REJECT') await unlockAsset(tx, actor, t.assetId, t.docNo, 'ASSET_TRANSFER', `ไม่อนุมัติโอนย้าย: ${comment}`);
    else if (!next) await completeTransfer(tx, actor, t.id);
    await writeAudit(tx, actor, {
      action: action === 'APPROVE' ? (next ? 'APPROVE_STEP' : 'APPROVE_FINAL') : 'REJECT', entityType: 'AssetTransfer', entityId: t.id,
      summary: `${action === 'APPROVE' ? 'อนุมัติ' : 'ไม่อนุมัติ'} ${t.docNo} ขั้น ${step.stepName}`, after: { comment },
    });
  });
}

export async function cancelTransfer(actor: Actor, transferId: number, comment?: string) {
  return prisma.$transaction(async (tx) => {
    const t = await tx.assetTransfer.findUnique({ where: { id: transferId } });
    if (!t) throw new AppError('ไม่พบเอกสาร');
    if (t.requestedById !== actor.id) throw new ForbiddenError('ยกเลิกได้เฉพาะผู้ร้องขอ');
    const res = await tx.assetTransfer.updateMany({ where: { id: t.id, status: 'PENDING' }, data: { status: 'CANCELLED', completedAt: new Date() } });
    if (res.count !== 1) throw new AppError('ยกเลิกได้เฉพาะเอกสารที่รออนุมัติ');
    await recordApproval(tx, actor, { docType: 'ASSET_TRANSFER', docId: t.id, docNo: t.docNo, stepNo: 0, stepName: 'ผู้ร้องขอ', action: 'CANCEL', comment });
    await unlockAsset(tx, actor, t.assetId, t.docNo, 'ASSET_TRANSFER', 'ยกเลิกคำขอโอนย้าย');
    await writeAudit(tx, actor, { action: 'CANCEL', entityType: 'AssetTransfer', entityId: t.id, summary: `ยกเลิก ${t.docNo}` });
  });
}

export async function getTransfer(id: number) {
  const t = await prisma.assetTransfer.findUnique({ where: { id }, include: { asset: true, requestedBy: true, toCustodian: true } });
  if (!t) return null;
  const ids = [t.fromDepartmentId, t.toDepartmentId];
  const [depts, ccs, locs, fromCust] = await Promise.all([
    prisma.department.findMany({ where: { id: { in: ids } } }),
    prisma.costCenter.findMany({ where: { id: { in: [t.fromCostCenterId, t.toCostCenterId] } } }),
    prisma.location.findMany({ where: { id: { in: [t.fromLocationId, t.toLocationId] } } }),
    t.fromCustodianId ? prisma.user.findUnique({ where: { id: t.fromCustodianId } }) : null,
  ]);
  const n = <T extends { id: number; code: string; name: string }>(list: T[], id: number) => {
    const x = list.find((i) => i.id === id);
    return x ? `${x.code} - ${x.name}` : '-';
  };
  return {
    ...t,
    from: { department: n(depts, t.fromDepartmentId), costCenter: n(ccs, t.fromCostCenterId), location: n(locs, t.fromLocationId), custodian: fromCust?.fullName ?? '-' },
    to: { department: n(depts, t.toDepartmentId), costCenter: n(ccs, t.toCostCenterId), location: n(locs, t.toLocationId), custodian: t.toCustodian?.fullName ?? '-' },
  };
}
