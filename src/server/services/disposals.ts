import { Prisma, type DisposalType } from '@prisma/client';
import { z } from 'zod';
import { prisma, type Tx } from '@/lib/db';
import { AppError, ForbiddenError } from '@/lib/errors';
import { calcDepreciation } from '@/lib/depreciation';
import { type Actor, assertCan } from '../actor';
import { writeAudit } from '../audit';
import { nextDocNo } from '../docno';
import { getSteps, firstStepNo, nextStepNo, assertEligible, recordApproval } from '../approval';
import { saveAttachments } from '../attachments';
import { unlockAsset } from './transfers';

export const disposalSchema = z.object({
  assetId: z.coerce.number().int().positive(),
  disposalType: z.enum(['SALE', 'WRITE_OFF', 'DONATION', 'SCRAP']),
  disposalDate: z.coerce.date(),
  saleAmount: z.coerce.number().min(0, 'ราคาขายต้องไม่ติดลบ').default(0),
  buyer: z.preprocess((v) => (v === '' ? null : v), z.string().max(200).nullable().optional()),
  reason: z.string().trim().min(3, 'กรุณาระบุเหตุผล').max(2000),
});

/** คำนวณมูลค่าตามบัญชีและกำไร/ขาดทุน ณ วันจำหน่าย */
export async function previewDisposal(assetId: number, disposalDate: Date, saleAmount: number, type: DisposalType) {
  const a = await prisma.asset.findUnique({ where: { id: assetId }, include: { depMethod: true } });
  if (!a) throw new AppError('ไม่พบสินทรัพย์');
  return computeDisposal(a, disposalDate, saleAmount, type);
}

function computeDisposal(
  a: { cost: Prisma.Decimal; salvageValue: Prisma.Decimal; usefulLifeMonths: number; acquisitionDate: Date; depMethod: { code: string } },
  disposalDate: Date, saleAmount: number, type: DisposalType,
) {
  const dep = calcDepreciation({ cost: Number(a.cost), salvageValue: Number(a.salvageValue), usefulLifeMonths: a.usefulLifeMonths, acquisitionDate: a.acquisitionDate, methodCode: a.depMethod.code }, disposalDate);
  const sale = type === 'WRITE_OFF' || type === 'DONATION' ? 0 : saleAmount;
  return { cost: Number(a.cost), accumDep: dep.accumDep, bookValue: dep.bookValue, saleAmount: sale, gainLoss: Math.round((sale - dep.bookValue) * 100) / 100 };
}

export async function createDisposal(actor: Actor, raw: unknown, files: File[] = []) {
  assertCan(actor, 'disposal.create');
  const d = disposalSchema.parse(raw);
  return prisma.$transaction(async (tx) => {
    const a = await tx.asset.findUnique({ where: { id: d.assetId }, include: { depMethod: true } });
    if (!a) throw new AppError('ไม่พบสินทรัพย์');
    if (!['ACTIVE', 'UNDER_REPAIR', 'LOST'].includes(a.status)) throw new AppError('สินทรัพย์สถานะนี้ขอจำหน่าย/ตัดบัญชีไม่ได้');
    if (d.disposalDate < a.acquisitionDate) throw new AppError('วันที่จำหน่ายต้องไม่ก่อนวันที่ได้มา');
    if (d.disposalType === 'SALE' && d.saleAmount <= 0) throw new AppError('การขายต้องระบุราคาขายมากกว่า 0');
    const calc = computeDisposal(a, d.disposalDate, d.saleAmount, d.disposalType);

    const lock = await tx.asset.updateMany({
      where: { id: a.id, status: a.status, version: a.version },
      data: { status: 'PENDING_DISPOSAL', statusBeforeLock: a.status, version: { increment: 1 } },
    });
    if (lock.count !== 1) throw new AppError('สินทรัพย์ถูกทำรายการโดยผู้อื่นพร้อมกัน กรุณาลองใหม่');

    const docNo = await nextDocNo(tx, 'DSP');
    const steps = await getSteps(tx, 'ASSET_DISPOSAL', calc.cost);
    const first = firstStepNo(steps);
    const rec = await tx.assetDisposal.create({
      data: {
        docNo, assetId: a.id, disposalType: d.disposalType, requestedById: actor.id, disposalDate: d.disposalDate,
        cost: new Prisma.Decimal(calc.cost), accumDep: new Prisma.Decimal(calc.accumDep), bookValue: new Prisma.Decimal(calc.bookValue),
        saleAmount: new Prisma.Decimal(calc.saleAmount), gainLoss: new Prisma.Decimal(calc.gainLoss),
        buyer: d.buyer ?? null, reason: d.reason, currentStep: first ?? 0,
      },
    });
    await recordApproval(tx, actor, { docType: 'ASSET_DISPOSAL', docId: rec.id, docNo, stepNo: 0, stepName: 'ผู้ร้องขอ', action: 'SUBMIT' });
    await saveAttachments(tx, actor, 'DISPOSAL', rec.id, files);
    await tx.assetMovement.create({
      data: { assetId: a.id, movementType: 'STATUS_CHANGE', refDocType: 'ASSET_DISPOSAL', refDocNo: docNo, fromStatus: a.status, toStatus: 'PENDING_DISPOSAL', remark: 'ส่งคำขอจำหน่าย/ตัดบัญชี', createdById: actor.id },
    });
    await writeAudit(tx, actor, { action: 'CREATE', entityType: 'AssetDisposal', entityId: rec.id, summary: `สร้างคำขอ${d.disposalType === 'WRITE_OFF' ? 'ตัดบัญชี' : 'จำหน่าย'} ${docNo} สำหรับ ${a.assetNo}`, after: rec });
    if (!first) await completeDisposal(tx, actor, rec.id);
    return rec;
  });
}

async function completeDisposal(tx: Tx, actor: Actor, id: number) {
  const r = await tx.assetDisposal.update({ where: { id }, data: { status: 'APPROVED', completedAt: new Date() }, include: { asset: true } });
  const toStatus = r.disposalType === 'WRITE_OFF' ? 'WRITTEN_OFF' : 'DISPOSED';
  await tx.asset.update({ where: { id: r.assetId }, data: { status: toStatus, statusBeforeLock: null, disposedAt: r.disposalDate, version: { increment: 1 } } });
  await tx.assetMovement.create({
    data: {
      assetId: r.assetId, movementType: r.disposalType === 'WRITE_OFF' ? 'WRITE_OFF' : 'DISPOSAL', refDocType: 'ASSET_DISPOSAL', refDocNo: r.docNo,
      fromStatus: 'PENDING_DISPOSAL', toStatus, fromDepartmentId: r.asset.departmentId, fromLocationId: r.asset.locationId, fromCostCenterId: r.asset.costCenterId,
      amount: r.saleAmount, remark: `มูลค่าตามบัญชี ${r.bookValue} / กำไร(ขาดทุน) ${r.gainLoss}`, createdById: actor.id,
    },
  });
  await writeAudit(tx, actor, {
    action: 'DISPOSAL_POSTED', entityType: 'Asset', entityId: r.assetId, summary: `${r.asset.assetNo} → ${toStatus} ตามเอกสาร ${r.docNo}`,
    before: { status: 'PENDING_DISPOSAL' }, after: { status: toStatus, bookValue: r.bookValue, saleAmount: r.saleAmount, gainLoss: r.gainLoss },
  });
}

export async function actOnDisposal(actor: Actor, id: number, action: 'APPROVE' | 'REJECT', comment?: string) {
  if (action === 'REJECT' && !comment?.trim()) throw new AppError('กรุณาระบุเหตุผลที่ไม่อนุมัติ');
  return prisma.$transaction(async (tx) => {
    const r = await tx.assetDisposal.findUnique({ where: { id }, include: { asset: true } });
    if (!r) throw new AppError('ไม่พบเอกสาร');
    if (r.status !== 'PENDING') throw new AppError('เอกสารนี้ไม่อยู่ในสถานะรออนุมัติ');
    const steps = await getSteps(tx, 'ASSET_DISPOSAL', Number(r.cost));
    const step = assertEligible(actor, steps, r.currentStep, { requesterId: r.requestedById, assetDepartmentId: r.asset.departmentId, amount: Number(r.cost) });
    const next = action === 'APPROVE' ? nextStepNo(steps, r.currentStep) : null;
    const res = await tx.assetDisposal.updateMany({
      where: { id: r.id, status: 'PENDING', currentStep: r.currentStep },
      data: action === 'REJECT' ? { status: 'REJECTED', completedAt: new Date() } : next ? { currentStep: next } : { updatedAt: new Date() },
    });
    if (res.count !== 1) throw new AppError('เอกสารถูกดำเนินการโดยผู้อื่นแล้ว กรุณารีเฟรช');
    await recordApproval(tx, actor, { docType: 'ASSET_DISPOSAL', docId: r.id, docNo: r.docNo, stepNo: step.stepNo, stepName: step.stepName, action, comment });
    if (action === 'REJECT') await unlockAsset(tx, actor, r.assetId, r.docNo, 'ASSET_DISPOSAL', `ไม่อนุมัติจำหน่าย: ${comment}`);
    else if (!next) await completeDisposal(tx, actor, r.id);
    await writeAudit(tx, actor, {
      action: action === 'APPROVE' ? (next ? 'APPROVE_STEP' : 'APPROVE_FINAL') : 'REJECT', entityType: 'AssetDisposal', entityId: r.id,
      summary: `${action === 'APPROVE' ? 'อนุมัติ' : 'ไม่อนุมัติ'} ${r.docNo} ขั้น ${step.stepName}`, after: { comment },
    });
  });
}

export async function cancelDisposal(actor: Actor, id: number, comment?: string) {
  return prisma.$transaction(async (tx) => {
    const r = await tx.assetDisposal.findUnique({ where: { id } });
    if (!r) throw new AppError('ไม่พบเอกสาร');
    if (r.requestedById !== actor.id) throw new ForbiddenError('ยกเลิกได้เฉพาะผู้ร้องขอ');
    const res = await tx.assetDisposal.updateMany({ where: { id: r.id, status: 'PENDING' }, data: { status: 'CANCELLED', completedAt: new Date() } });
    if (res.count !== 1) throw new AppError('ยกเลิกได้เฉพาะเอกสารที่รออนุมัติ');
    await recordApproval(tx, actor, { docType: 'ASSET_DISPOSAL', docId: r.id, docNo: r.docNo, stepNo: 0, stepName: 'ผู้ร้องขอ', action: 'CANCEL', comment });
    await unlockAsset(tx, actor, r.assetId, r.docNo, 'ASSET_DISPOSAL', 'ยกเลิกคำขอจำหน่าย');
    await writeAudit(tx, actor, { action: 'CANCEL', entityType: 'AssetDisposal', entityId: r.id, summary: `ยกเลิก ${r.docNo}` });
  });
}
