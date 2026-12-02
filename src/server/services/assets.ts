import { Prisma, type AssetStatus } from '@prisma/client';
import { z } from 'zod';
import { prisma, type Tx } from '@/lib/db';
import { AppError, ForbiddenError } from '@/lib/errors';
import { calcDepreciation } from '@/lib/depreciation';
import { type Actor, assertCan, can } from '../actor';
import { writeAudit, diff } from '../audit';
import { nextDocNo } from '../docno';
import { getSteps, firstStepNo, nextStepNo, assertEligible, recordApproval } from '../approval';
import { saveAttachments, saveAttachment } from '../attachments';

// ------------------------------------------------------------------
// Validation
// ------------------------------------------------------------------

const optStr = (max: number) =>
  z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? null : typeof v === 'string' ? v.trim() : v), z.string().max(max).nullable().optional());
const id = z.coerce.number().int().positive();
const optId = z.preprocess((v) => (v === '' || v == null ? null : v), z.coerce.number().int().positive().nullable().optional());

export const assetInputSchema = z
  .object({
    name: z.string().trim().min(1, 'กรุณากรอกชื่อสินทรัพย์').max(300),
    description: optStr(5000),
    classId: id,
    categoryId: optId,
    companyId: id,
    departmentId: id,
    costCenterId: id,
    locationId: id,
    custodianId: optId,
    acquisitionDate: z.coerce.date({ invalid_type_error: 'วันที่ได้มาไม่ถูกต้อง' }),
    cost: z.coerce.number().min(0, 'ราคาทุนต้องไม่ติดลบ').max(9_999_999_999_999),
    salvageValue: z.coerce.number().min(0).default(0),
    usefulLifeMonths: z.coerce.number().int().min(1, 'อายุการใช้งานต้องมากกว่า 0').max(1200),
    depMethodId: id,
    inventoryNo: optStr(50),
    serialNo: optStr(100),
    brand: optStr(100),
    model: optStr(100),
  })
  .refine((d) => d.salvageValue <= d.cost, { message: 'มูลค่าคงเหลือ (ซาก) ต้องไม่เกินราคาทุน', path: ['salvageValue'] })
  .refine((d) => d.acquisitionDate <= new Date(Date.now() + 86400000), { message: 'วันที่ได้มาต้องไม่เป็นวันในอนาคต', path: ['acquisitionDate'] });

export type AssetInput = z.infer<typeof assetInputSchema>;

/** ตรวจความสอดคล้องของข้อมูลอ้างอิง */
async function validateRefs(tx: Tx, d: Pick<AssetInput, 'classId' | 'categoryId' | 'companyId' | 'departmentId' | 'costCenterId' | 'locationId' | 'custodianId' | 'depMethodId'>) {
  const [cls, cat, comp, dept, cc, loc, cust, dep] = await Promise.all([
    tx.assetClass.findUnique({ where: { id: d.classId } }),
    d.categoryId ? tx.assetCategory.findUnique({ where: { id: d.categoryId } }) : null,
    tx.company.findUnique({ where: { id: d.companyId } }),
    tx.department.findUnique({ where: { id: d.departmentId } }),
    tx.costCenter.findUnique({ where: { id: d.costCenterId } }),
    tx.location.findUnique({ where: { id: d.locationId } }),
    d.custodianId ? tx.user.findUnique({ where: { id: d.custodianId } }) : null,
    tx.depreciationMethod.findUnique({ where: { id: d.depMethodId } }),
  ]);
  if (!cls?.isActive) throw new AppError('ประเภทสินทรัพย์ไม่ถูกต้องหรือถูกปิดใช้งาน');
  if (d.categoryId && (!cat?.isActive || cat.classId !== d.classId)) throw new AppError('หมวดหมู่ไม่อยู่ภายใต้ประเภทสินทรัพย์ที่เลือก');
  if (!comp?.isActive) throw new AppError('บริษัทไม่ถูกต้อง');
  if (!dept?.isActive) throw new AppError('แผนกไม่ถูกต้อง');
  if (!cc?.isActive) throw new AppError('ศูนย์ต้นทุนไม่ถูกต้อง');
  if (cc.departmentId && cc.departmentId !== d.departmentId) throw new AppError(`ศูนย์ต้นทุน ${cc.code} ไม่ได้สังกัดแผนกที่เลือก`);
  if (!loc?.isActive) throw new AppError('ที่ตั้งไม่ถูกต้อง');
  if (d.custodianId && !cust?.isActive) throw new AppError('ผู้ดูแลไม่ถูกต้อง');
  if (!dep?.isActive) throw new AppError('วิธีคิดค่าเสื่อมไม่ถูกต้อง');
  return { cls, dept };
}

async function assertNoDuplicate(tx: Tx, d: AssetInput, excludeId?: number) {
  if (d.inventoryNo) {
    const dup = await tx.asset.findFirst({ where: { inventoryNo: d.inventoryNo, NOT: excludeId ? { id: excludeId } : undefined } });
    if (dup) throw new AppError(`หมายเลขครุภัณฑ์ ${d.inventoryNo} ซ้ำกับสินทรัพย์ ${dup.assetNo}`);
  }
  if (d.serialNo) {
    const dup = await tx.asset.findFirst({ where: { companyId: d.companyId, serialNo: d.serialNo, NOT: excludeId ? { id: excludeId } : undefined } });
    if (dup) throw new AppError(`หมายเลขซีเรียล ${d.serialNo} ซ้ำกับสินทรัพย์ ${dup.assetNo}`);
  }
}

const assetSnapshot = (a: Record<string, unknown>) => {
  const { createdAt: _c, updatedAt: _u, ...rest } = a;
  return rest;
};

// ------------------------------------------------------------------
// Create (ส่งขออนุมัติ)
// ------------------------------------------------------------------

export async function createAsset(actor: Actor, raw: unknown, files: File[] = [], image?: File | null) {
  assertCan(actor, 'asset.create');
  const d = assetInputSchema.parse(raw);
  return prisma.$transaction(async (tx) => {
    const { cls } = await validateRefs(tx, d);
    await assertNoDuplicate(tx, d);
    const assetNo = await nextDocNo(tx, cls.code, d.acquisitionDate.getFullYear());
    const steps = await getSteps(tx, 'ASSET_CREATE', d.cost);
    const first = firstStepNo(steps);

    const asset = await tx.asset.create({
      data: {
        ...d,
        assetNo,
        cost: new Prisma.Decimal(d.cost),
        salvageValue: new Prisma.Decimal(d.salvageValue),
        status: first ? 'DRAFT' : 'ACTIVE',
        createStatus: first ? 'PENDING' : 'APPROVED',
        createStep: first ?? 0,
        createdById: actor.id,
      },
    });
    await recordApproval(tx, actor, { docType: 'ASSET_CREATE', docId: asset.id, docNo: assetNo, stepNo: 0, stepName: 'ผู้ร้องขอ', action: 'SUBMIT' });
    if (!first) await activateAsset(tx, actor, asset.id);

    await saveAttachments(tx, actor, 'ASSET', asset.id, files);
    if (image) {
      const img = await saveAttachment(tx, actor, 'ASSET', asset.id, image);
      await tx.asset.update({ where: { id: asset.id }, data: { imageAttachmentId: img.id } });
    }
    await writeAudit(tx, actor, { action: 'CREATE', entityType: 'Asset', entityId: asset.id, summary: `บันทึกสินทรัพย์ใหม่ ${assetNo} ${d.name}`, after: assetSnapshot(asset) });
    return asset;
  });
}

async function activateAsset(tx: Tx, actor: Actor, assetId: number) {
  const a = await tx.asset.update({ where: { id: assetId }, data: { status: 'ACTIVE', createStatus: 'APPROVED', version: { increment: 1 } } });
  await tx.assetMovement.create({
    data: {
      assetId, movementType: 'CREATE', refDocType: 'ASSET_CREATE', refDocNo: a.assetNo,
      fromStatus: 'DRAFT', toStatus: 'ACTIVE',
      toDepartmentId: a.departmentId, toLocationId: a.locationId, toCostCenterId: a.costCenterId, toCustodianId: a.custodianId,
      amount: a.cost, remark: 'ขึ้นทะเบียนสินทรัพย์', createdById: actor.id,
    },
  });
  return a;
}

/** อนุมัติ/ไม่อนุมัติคำขอสร้างสินทรัพย์ */
export async function actOnAssetCreate(actor: Actor, assetId: number, action: 'APPROVE' | 'REJECT', comment?: string) {
  if (action === 'REJECT' && !comment?.trim()) throw new AppError('กรุณาระบุเหตุผลที่ไม่อนุมัติ');
  return prisma.$transaction(async (tx) => {
    const a = await tx.asset.findUnique({ where: { id: assetId } });
    if (!a) throw new AppError('ไม่พบสินทรัพย์');
    if (a.createStatus !== 'PENDING' || a.status !== 'DRAFT') throw new AppError('คำขอนี้ไม่อยู่ในสถานะรออนุมัติ');
    const steps = await getSteps(tx, 'ASSET_CREATE', Number(a.cost));
    const step = assertEligible(actor, steps, a.createStep, { requesterId: a.createdById, assetDepartmentId: a.departmentId, amount: Number(a.cost) });

    // conditional update ป้องกันอนุมัติซ้ำพร้อมกัน
    const next = action === 'APPROVE' ? nextStepNo(steps, a.createStep) : null;
    const res = await tx.asset.updateMany({
      where: { id: a.id, createStep: a.createStep, createStatus: 'PENDING' },
      data:
        action === 'REJECT'
          ? { createStatus: 'REJECTED', status: 'REJECTED', version: { increment: 1 } }
          : next
            ? { createStep: next, version: { increment: 1 } }
            : { createStep: a.createStep, version: { increment: 1 } },
    });
    if (res.count !== 1) throw new AppError('เอกสารถูกดำเนินการโดยผู้อื่นแล้ว กรุณารีเฟรช');

    await recordApproval(tx, actor, { docType: 'ASSET_CREATE', docId: a.id, docNo: a.assetNo, stepNo: step.stepNo, stepName: step.stepName, action, comment });
    if (action === 'APPROVE' && !next) await activateAsset(tx, actor, a.id);
    await writeAudit(tx, actor, {
      action: action === 'APPROVE' ? (next ? 'APPROVE_STEP' : 'APPROVE_FINAL') : 'REJECT',
      entityType: 'Asset', entityId: a.id,
      summary: `${action === 'APPROVE' ? 'อนุมัติ' : 'ไม่อนุมัติ'}การสร้างสินทรัพย์ ${a.assetNo} ขั้น ${step.stepName}`,
      before: { status: a.status, createStep: a.createStep }, after: { comment },
    });
  });
}

/** ผู้ร้องขอส่งคำขอสร้างที่ถูกปฏิเสธกลับเข้าอนุมัติใหม่ (หลังแก้ไข) */
export async function resubmitAsset(actor: Actor, assetId: number) {
  return prisma.$transaction(async (tx) => {
    const a = await tx.asset.findUnique({ where: { id: assetId } });
    if (!a) throw new AppError('ไม่พบสินทรัพย์');
    if (a.status !== 'REJECTED') throw new AppError('ส่งใหม่ได้เฉพาะคำขอที่ไม่อนุมัติ');
    if (a.createdById !== actor.id && !can(actor, 'asset.edit')) throw new ForbiddenError();
    const steps = await getSteps(tx, 'ASSET_CREATE', Number(a.cost));
    const first = firstStepNo(steps);
    await tx.asset.update({ where: { id: a.id }, data: { status: 'DRAFT', createStatus: 'PENDING', createStep: first ?? 0, version: { increment: 1 } } });
    await recordApproval(tx, actor, { docType: 'ASSET_CREATE', docId: a.id, docNo: a.assetNo, stepNo: 0, stepName: 'ผู้ร้องขอ (ส่งใหม่)', action: 'SUBMIT' });
    if (!first) await activateAsset(tx, actor, a.id);
    await writeAudit(tx, actor, { action: 'RESUBMIT', entityType: 'Asset', entityId: a.id, summary: `ส่งคำขอสร้าง ${a.assetNo} ใหม่` });
  });
}

// ------------------------------------------------------------------
// Update (แก้ไข) — optimistic locking ด้วย version
// ------------------------------------------------------------------

const ORG_FIELDS = ['companyId', 'departmentId', 'costCenterId', 'locationId', 'custodianId'] as const;
const FIN_FIELDS = ['acquisitionDate', 'cost', 'salvageValue', 'usefulLifeMonths', 'depMethodId', 'classId'] as const;

export async function updateAsset(actor: Actor, assetId: number, raw: unknown, expectedVersion: number, image?: File | null) {
  const d = assetInputSchema.parse(raw);
  return prisma.$transaction(async (tx) => {
    const a = await tx.asset.findUnique({ where: { id: assetId } });
    if (!a) throw new AppError('ไม่พบสินทรัพย์');
    const isDraftOwner = (a.status === 'DRAFT' || a.status === 'REJECTED') && a.createdById === actor.id;
    if (!isDraftOwner) assertCan(actor, 'asset.edit');
    if (['DISPOSED', 'WRITTEN_OFF'].includes(a.status)) throw new AppError('สินทรัพย์ที่จำหน่าย/ตัดบัญชีแล้วแก้ไขไม่ได้');
    if (['IN_TRANSFER', 'PENDING_DISPOSAL'].includes(a.status)) throw new AppError('สินทรัพย์อยู่ระหว่างทำธุรกรรม แก้ไขไม่ได้จนกว่าจะเสร็จสิ้น');

    const registered = !['DRAFT', 'REJECTED'].includes(a.status);
    if (registered) {
      // หลังขึ้นทะเบียนแล้ว: เปลี่ยนแผนก/ที่ตั้ง/ผู้ดูแลต้องผ่าน "โอนย้าย" เท่านั้น, ข้อมูลการเงินห้ามแก้
      for (const f of ORG_FIELDS) if ((d[f] ?? null) !== (a[f] ?? null)) throw new AppError('สินทรัพย์ที่ขึ้นทะเบียนแล้ว การเปลี่ยนบริษัท/แผนก/ศูนย์ต้นทุน/ที่ตั้ง/ผู้ดูแล ต้องทำผ่านการโอนย้าย');
      for (const f of FIN_FIELDS) {
        const before = f === 'acquisitionDate' ? a.acquisitionDate.toISOString().slice(0, 10) : String(a[f]);
        const after = f === 'acquisitionDate' ? d.acquisitionDate.toISOString().slice(0, 10) : String(d[f]);
        if (f === 'cost' || f === 'salvageValue' ? Number(before) !== Number(after) : before !== after)
          throw new AppError('สินทรัพย์ที่ขึ้นทะเบียนแล้วไม่สามารถแก้ไขข้อมูลทางบัญชี (ประเภท ราคาทุน วันที่ได้มา อายุ ค่าซาก วิธีคิดค่าเสื่อม) ได้');
      }
    }
    await validateRefs(tx, d);
    await assertNoDuplicate(tx, d, a.id);

    const res = await tx.asset.updateMany({
      where: { id: a.id, version: expectedVersion },
      data: { ...d, cost: new Prisma.Decimal(d.cost), salvageValue: new Prisma.Decimal(d.salvageValue), version: { increment: 1 } },
    });
    if (res.count !== 1) throw new AppError('ข้อมูลถูกแก้ไขโดยผู้ใช้อื่นระหว่างที่คุณแก้ไข กรุณาโหลดหน้าใหม่แล้วลองอีกครั้ง');
    if (image) {
      const img = await saveAttachment(tx, actor, 'ASSET', a.id, image);
      await tx.asset.update({ where: { id: a.id }, data: { imageAttachmentId: img.id } });
    }
    const after = await tx.asset.findUniqueOrThrow({ where: { id: a.id } });
    const ch = diff(assetSnapshot(a), assetSnapshot(after));
    await writeAudit(tx, actor, { action: 'UPDATE', entityType: 'Asset', entityId: a.id, summary: `แก้ไข ${a.assetNo}: ${ch.changed.join(', ') || 'ไม่มีการเปลี่ยนแปลง'}`, before: ch.before, after: ch.after });
    return after;
  });
}

// ------------------------------------------------------------------
// Status change (ซ่อมแซม / สูญหาย / กลับมาใช้งาน)
// ------------------------------------------------------------------

const MANUAL_STATUSES: AssetStatus[] = ['ACTIVE', 'UNDER_REPAIR', 'LOST'];

export async function changeAssetStatus(actor: Actor, assetId: number, toStatus: AssetStatus, remark: string) {
  assertCan(actor, 'asset.status');
  if (!MANUAL_STATUSES.includes(toStatus)) throw new AppError('เปลี่ยนเป็นสถานะนี้โดยตรงไม่ได้ (ต้องผ่านธุรกรรม)');
  if (!remark?.trim()) throw new AppError('กรุณาระบุเหตุผล');
  return prisma.$transaction(async (tx) => {
    const a = await tx.asset.findUnique({ where: { id: assetId } });
    if (!a) throw new AppError('ไม่พบสินทรัพย์');
    if (!MANUAL_STATUSES.includes(a.status)) throw new AppError('สินทรัพย์อยู่ในสถานะที่เปลี่ยนเองไม่ได้');
    if (a.status === toStatus) throw new AppError('สถานะเดิมกับสถานะใหม่เหมือนกัน');
    const res = await tx.asset.updateMany({ where: { id: a.id, status: a.status }, data: { status: toStatus, version: { increment: 1 } } });
    if (res.count !== 1) throw new AppError('สถานะถูกเปลี่ยนโดยผู้อื่นแล้ว');
    await tx.assetMovement.create({ data: { assetId: a.id, movementType: 'STATUS_CHANGE', fromStatus: a.status, toStatus, remark, createdById: actor.id } });
    await writeAudit(tx, actor, { action: 'STATUS_CHANGE', entityType: 'Asset', entityId: a.id, summary: `${a.assetNo}: ${a.status} → ${toStatus}`, before: { status: a.status }, after: { status: toStatus, remark } });
  });
}

// ------------------------------------------------------------------
// Queries
// ------------------------------------------------------------------

export type AssetFilter = {
  q?: string; status?: string; classId?: string; departmentId?: string; locationId?: string; costCenterId?: string; companyId?: string;
  page?: string; pageSize?: number;
};

export function assetWhere(f: AssetFilter): Prisma.AssetWhereInput {
  const w: Prisma.AssetWhereInput = {};
  if (f.q?.trim()) {
    const q = f.q.trim();
    w.OR = [
      { assetNo: { contains: q, mode: 'insensitive' } },
      { name: { contains: q, mode: 'insensitive' } },
      { inventoryNo: { contains: q, mode: 'insensitive' } },
      { serialNo: { contains: q, mode: 'insensitive' } },
      { brand: { contains: q, mode: 'insensitive' } },
      { model: { contains: q, mode: 'insensitive' } },
    ];
  }
  if (f.status) w.status = f.status as AssetStatus;
  if (f.classId) w.classId = Number(f.classId);
  if (f.departmentId) w.departmentId = Number(f.departmentId);
  if (f.locationId) w.locationId = Number(f.locationId);
  if (f.costCenterId) w.costCenterId = Number(f.costCenterId);
  if (f.companyId) w.companyId = Number(f.companyId);
  return w;
}

export const assetListInclude = {
  assetClass: true, department: true, location: true, costCenter: true, custodian: { select: { id: true, fullName: true } }, depMethod: true, company: true, category: true,
} satisfies Prisma.AssetInclude;

export async function listAssets(f: AssetFilter) {
  const pageSize = f.pageSize ?? 20;
  const page = Math.max(1, Number(f.page || 1));
  const where = assetWhere(f);
  const [total, rows, sum] = await Promise.all([
    prisma.asset.count({ where }),
    prisma.asset.findMany({ where, include: assetListInclude, orderBy: { assetNo: 'asc' }, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.asset.aggregate({ where, _sum: { cost: true } }),
  ]);
  return { total, page, pageSize, rows: rows.map((r) => withNbv(r)), sumCost: Number(sum._sum.cost ?? 0) };
}

export function withNbv<T extends { cost: Prisma.Decimal; salvageValue: Prisma.Decimal; usefulLifeMonths: number; acquisitionDate: Date; depMethod: { code: string }; status: AssetStatus }>(a: T, asOf = new Date()) {
  const dep = ['DISPOSED', 'WRITTEN_OFF', 'DRAFT', 'REJECTED'].includes(a.status)
    ? { monthsElapsed: 0, monthlyDep: 0, accumDep: 0, bookValue: a.status === 'DRAFT' || a.status === 'REJECTED' ? Number(a.cost) : 0 }
    : calcDepreciation({ cost: Number(a.cost), salvageValue: Number(a.salvageValue), usefulLifeMonths: a.usefulLifeMonths, acquisitionDate: a.acquisitionDate, methodCode: a.depMethod.code }, asOf);
  return { ...a, dep };
}

export async function getAsset(id: number) {
  const a = await prisma.asset.findUnique({ where: { id }, include: { ...assetListInclude, createdBy: { select: { fullName: true } } } });
  return a ? withNbv(a) : null;
}

export async function findAssetByCode(code: string) {
  const c = code.trim();
  return prisma.asset.findFirst({ where: { OR: [{ assetNo: c }, { inventoryNo: c }, { serialNo: c }] } });
}
