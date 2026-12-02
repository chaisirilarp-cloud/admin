import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { type Actor, assertCan } from '../actor';
import { writeAudit, diff } from '../audit';

/**
 * ข้อมูลพื้นฐานแบบ config-driven — เพิ่มตารางใหม่ได้โดยเพิ่ม entry ใน MASTER
 * ไม่มีการลบจริง (ป้องกันข้อมูลอ้างอิงขาดหาย) ใช้การ "ปิดใช้งาน" แทน
 */
type MasterRefKey = 'company' | 'businessUnit' | 'department' | 'costCenter' | 'location' | 'depreciationMethod' | 'assetClass' | 'assetCategory';

export type FieldDef = {
  name: string;
  label: string;
  type: 'text' | 'number' | 'ref' | 'textarea';
  required?: boolean;
  ref?: MasterRefKey; // สำหรับ type=ref
  max?: number;
};

export const MASTER = {
  company: { label: 'บริษัท', model: 'company', fields: [
    { name: 'code', label: 'รหัส', type: 'text', required: true, max: 20 },
    { name: 'name', label: 'ชื่อบริษัท', type: 'text', required: true, max: 200 },
    { name: 'taxId', label: 'เลขประจำตัวผู้เสียภาษี', type: 'text', max: 20 },
  ] },
  businessUnit: { label: 'หน่วยธุรกิจ (BU)', model: 'businessUnit', fields: [
    { name: 'code', label: 'รหัส', type: 'text', required: true, max: 20 },
    { name: 'name', label: 'ชื่อหน่วยธุรกิจ', type: 'text', required: true, max: 200 },
    { name: 'companyId', label: 'บริษัท', type: 'ref', ref: 'company', required: true },
  ] },
  department: { label: 'แผนก', model: 'department', fields: [
    { name: 'code', label: 'รหัส', type: 'text', required: true, max: 20 },
    { name: 'name', label: 'ชื่อแผนก', type: 'text', required: true, max: 200 },
    { name: 'businessUnitId', label: 'หน่วยธุรกิจ', type: 'ref', ref: 'businessUnit' },
  ] },
  costCenter: { label: 'ศูนย์ต้นทุน', model: 'costCenter', fields: [
    { name: 'code', label: 'รหัส', type: 'text', required: true, max: 20 },
    { name: 'name', label: 'ชื่อศูนย์ต้นทุน', type: 'text', required: true, max: 200 },
    { name: 'departmentId', label: 'แผนก', type: 'ref', ref: 'department' },
  ] },
  location: { label: 'ที่ตั้ง', model: 'location', fields: [
    { name: 'code', label: 'รหัส', type: 'text', required: true, max: 20 },
    { name: 'name', label: 'ชื่อที่ตั้ง', type: 'text', required: true, max: 200 },
    { name: 'building', label: 'อาคาร', type: 'text', max: 100 },
    { name: 'floor', label: 'ชั้น', type: 'text', max: 50 },
    { name: 'room', label: 'ห้อง', type: 'text', max: 50 },
    { name: 'address', label: 'ที่อยู่', type: 'textarea', max: 500 },
  ] },
  depreciationMethod: { label: 'วิธีคิดค่าเสื่อม', model: 'depreciationMethod', fields: [
    { name: 'code', label: 'รหัส (SL / DDB / NONE)', type: 'text', required: true, max: 20 },
    { name: 'name', label: 'ชื่อวิธี', type: 'text', required: true, max: 100 },
    { name: 'description', label: 'คำอธิบาย', type: 'textarea', max: 500 },
  ] },
  assetClass: { label: 'ประเภทสินทรัพย์', model: 'assetClass', fields: [
    { name: 'code', label: 'รหัส (ใช้เป็น prefix เลขที่สินทรัพย์)', type: 'text', required: true, max: 20 },
    { name: 'name', label: 'ชื่อประเภท', type: 'text', required: true, max: 200 },
    { name: 'glAccount', label: 'รหัสบัญชี GL', type: 'text', max: 30 },
    { name: 'defaultUsefulLife', label: 'อายุใช้งานเริ่มต้น (เดือน)', type: 'number', required: true },
    { name: 'defaultDepMethodId', label: 'วิธีคิดค่าเสื่อมเริ่มต้น', type: 'ref', ref: 'depreciationMethod' },
  ] },
  assetCategory: { label: 'หมวดหมู่สินทรัพย์', model: 'assetCategory', fields: [
    { name: 'code', label: 'รหัส', type: 'text', required: true, max: 20 },
    { name: 'name', label: 'ชื่อหมวดหมู่', type: 'text', required: true, max: 200 },
    { name: 'classId', label: 'ประเภทสินทรัพย์', type: 'ref', ref: 'assetClass', required: true },
  ] },
} satisfies Record<MasterRefKey, { label: string; model: string; fields: FieldDef[] }>;

export type MasterKey = keyof typeof MASTER;
export const isMasterKey = (k: string): k is MasterKey => k in MASTER;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const delegate = (k: MasterKey): any => (prisma as any)[MASTER[k].model];

export async function listMaster(k: MasterKey, opts: { activeOnly?: boolean } = {}) {
  return delegate(k).findMany({ where: opts.activeOnly ? { isActive: true } : undefined, orderBy: { code: 'asc' } }) as Promise<
    ({ id: number; code: string; name: string; isActive: boolean } & Record<string, unknown>)[]
  >;
}

function parse(k: MasterKey, fd: Record<string, unknown>) {
  const data: Record<string, unknown> = {};
  for (const f of MASTER[k].fields as FieldDef[]) {
    const raw = fd[f.name];
    const v = typeof raw === 'string' ? raw.trim() : raw;
    if (v === '' || v == null) {
      if (f.required) throw new AppError(`กรุณากรอก ${f.label}`);
      data[f.name] = null;
      continue;
    }
    if (f.type === 'number' || f.type === 'ref') {
      const n = Number(v);
      if (!Number.isInteger(n) || n < 0) throw new AppError(`${f.label} ต้องเป็นตัวเลขจำนวนเต็ม`);
      data[f.name] = n;
    } else {
      const s = String(v);
      if (f.max && s.length > f.max) throw new AppError(`${f.label} ยาวเกิน ${f.max} ตัวอักษร`);
      data[f.name] = f.name === 'code' ? s.toUpperCase() : s;
    }
  }
  return data;
}

export async function saveMaster(actor: Actor, k: MasterKey, id: number | null, fd: Record<string, unknown>) {
  assertCan(actor, 'master.manage');
  const data = parse(k, fd);
  return prisma.$transaction(async (tx) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const d = (tx as any)[MASTER[k].model];
    try {
      if (id) {
        const before = await d.findUnique({ where: { id } });
        if (!before) throw new AppError('ไม่พบข้อมูล');
        const after = await d.update({ where: { id }, data });
        const ch = diff(before, after);
        await writeAudit(tx, actor, { action: 'UPDATE', entityType: MASTER[k].model, entityId: id, summary: `แก้ไข${MASTER[k].label} ${after.code}`, before: ch.before, after: ch.after });
        return after;
      }
      const created = await d.create({ data });
      await writeAudit(tx, actor, { action: 'CREATE', entityType: MASTER[k].model, entityId: created.id, summary: `เพิ่ม${MASTER[k].label} ${created.code}`, after: created });
      return created;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new AppError(`รหัส ${data.code} มีอยู่แล้ว`);
      throw e;
    }
  });
}

export async function toggleMaster(actor: Actor, k: MasterKey, id: number) {
  assertCan(actor, 'master.manage');
  return prisma.$transaction(async (tx) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const d = (tx as any)[MASTER[k].model];
    const row = await d.findUnique({ where: { id } });
    if (!row) throw new AppError('ไม่พบข้อมูล');
    const after = await d.update({ where: { id }, data: { isActive: !row.isActive } });
    await writeAudit(tx, actor, { action: after.isActive ? 'ACTIVATE' : 'DEACTIVATE', entityType: MASTER[k].model, entityId: id, summary: `${after.isActive ? 'เปิด' : 'ปิด'}ใช้งาน${MASTER[k].label} ${row.code}`, before: { isActive: row.isActive }, after: { isActive: after.isActive } });
  });
}

/** ตัวเลือก dropdown สำหรับฟอร์มต่าง ๆ */
export async function lookups() {
  const [companies, departments, costCenters, locations, classes, categories, depMethods, users] = await Promise.all([
    prisma.company.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
    prisma.department.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
    prisma.costCenter.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
    prisma.location.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
    prisma.assetClass.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
    prisma.assetCategory.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
    prisma.depreciationMethod.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
    prisma.user.findMany({ where: { isActive: true }, orderBy: { fullName: 'asc' }, select: { id: true, fullName: true, departmentId: true } }),
  ]);
  return { companies, departments, costCenters, locations, classes, categories, depMethods, users };
}
export type Lookups = Awaited<ReturnType<typeof lookups>>;
