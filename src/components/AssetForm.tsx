'use client';
import { useMemo, useState } from 'react';
import { ActionForm, SubmitButton } from './ActionForm';
import type { ActionState } from '@/server/action';
import { toDateInput } from '@/lib/format';

type L = { id: number; code: string; name: string };
type Lookups = {
  companies: L[]; departments: L[]; locations: L[]; depMethods: L[];
  costCenters: (L & { departmentId: number | null })[];
  classes: (L & { defaultUsefulLife: number; defaultDepMethodId: number | null })[];
  categories: (L & { classId: number })[];
  users: { id: number; fullName: string }[];
};
type AssetValues = Partial<{
  id: number; version: number; name: string; description: string | null; classId: number; categoryId: number | null; companyId: number; departmentId: number;
  costCenterId: number; locationId: number; custodianId: number | null; acquisitionDate: Date | string; cost: string | number; salvageValue: string | number;
  usefulLifeMonths: number; depMethodId: number; inventoryNo: string | null; serialNo: string | null; brand: string | null; model: string | null;
}>;

export function AssetForm({ action, lk, initial = {}, lockOrg = false, lockFinance = false }: {
  action: (p: ActionState, fd: FormData) => Promise<ActionState>; lk: Lookups; initial?: AssetValues; lockOrg?: boolean; lockFinance?: boolean;
}) {
  const [classId, setClassId] = useState<number | ''>(initial.classId ?? '');
  const [deptId, setDeptId] = useState<number | ''>(initial.departmentId ?? '');
  const [life, setLife] = useState<number | ''>(initial.usefulLifeMonths ?? '');
  const [dep, setDep] = useState<number | ''>(initial.depMethodId ?? '');
  const cats = useMemo(() => lk.categories.filter((c) => c.classId === classId), [lk.categories, classId]);
  const ccs = useMemo(() => lk.costCenters.filter((c) => !c.departmentId || c.departmentId === deptId), [lk.costCenters, deptId]);
  const opt = (l: L) => <option key={l.id} value={l.id}>{l.code} - {l.name}</option>;
  const req = <span className="text-rose-500"> *</span>;
  const hidden: Record<string, string | number> = {};
  if (initial.id) { hidden.id = initial.id; hidden.version = initial.version ?? 1; }
  // ฟิลด์ที่ถูกล็อกต้องส่งค่าเดิมไปด้วย (disabled input ไม่ถูกส่ง)
  if (lockOrg) for (const k of ['companyId', 'departmentId', 'costCenterId', 'locationId', 'custodianId'] as const) hidden[k] = initial[k] ?? '';
  if (lockFinance) {
    hidden.classId = initial.classId ?? ''; hidden.acquisitionDate = toDateInput(initial.acquisitionDate); hidden.cost = String(initial.cost ?? '');
    hidden.salvageValue = String(initial.salvageValue ?? 0); hidden.usefulLifeMonths = initial.usefulLifeMonths ?? ''; hidden.depMethodId = initial.depMethodId ?? '';
  }

  return (
    <ActionForm action={action} className="space-y-5" hidden={hidden}>
      <section className="card card-body">
        <h2 className="mb-4">ข้อมูลทั่วไป</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <div className="lg:col-span-2"><label className="label">ชื่อสินทรัพย์{req}</label><input name="name" className="input" defaultValue={initial.name} required maxLength={300} /></div>
          <div><label className="label">ประเภทสินทรัพย์{req}</label>
            <select name="classId" className="input" required disabled={lockFinance} value={classId} onChange={(e) => {
              const id = Number(e.target.value) || ''; setClassId(id);
              const c = lk.classes.find((x) => x.id === id);
              if (c && !initial.id) { setLife(c.defaultUsefulLife); if (c.defaultDepMethodId) setDep(c.defaultDepMethodId); }
            }}>
              <option value="">— เลือก —</option>{lk.classes.map(opt)}
            </select>
          </div>
          <div><label className="label">หมวดหมู่</label><select name="categoryId" className="input" defaultValue={initial.categoryId ?? ''} key={classId}><option value="">— ไม่ระบุ —</option>{cats.map(opt)}</select></div>
          <div><label className="label">หมายเลขครุภัณฑ์</label><input name="inventoryNo" className="input" defaultValue={initial.inventoryNo ?? ''} maxLength={50} /></div>
          <div><label className="label">หมายเลขซีเรียล</label><input name="serialNo" className="input" defaultValue={initial.serialNo ?? ''} maxLength={100} /></div>
          <div><label className="label">ยี่ห้อ</label><input name="brand" className="input" defaultValue={initial.brand ?? ''} maxLength={100} /></div>
          <div><label className="label">รุ่น</label><input name="model" className="input" defaultValue={initial.model ?? ''} maxLength={100} /></div>
          <div><label className="label">รูปภาพสินทรัพย์</label><input name="image" type="file" accept="image/*" className="text-sm" /></div>
          <div className="md:col-span-2 lg:col-span-3"><label className="label">รายละเอียด</label><textarea name="description" rows={2} className="input" defaultValue={initial.description ?? ''} /></div>
        </div>
      </section>

      <section className="card card-body">
        <h2 className="mb-1">สังกัดและที่ตั้ง</h2>
        {lockOrg && <p className="mb-3 text-sm text-amber-700">สินทรัพย์ขึ้นทะเบียนแล้ว — การเปลี่ยนสังกัด/ที่ตั้ง/ผู้ดูแลต้องทำผ่านเมนู “โอนย้าย”</p>}
        <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <div><label className="label">บริษัท{req}</label><select name="companyId" className="input" required disabled={lockOrg} defaultValue={initial.companyId ?? (lk.companies.length === 1 ? lk.companies[0].id : '')}><option value="">— เลือก —</option>{lk.companies.map(opt)}</select></div>
          <div><label className="label">แผนก{req}</label><select name="departmentId" className="input" required disabled={lockOrg} value={deptId} onChange={(e) => setDeptId(Number(e.target.value) || '')}><option value="">— เลือก —</option>{lk.departments.map(opt)}</select></div>
          <div><label className="label">ศูนย์ต้นทุน{req}</label><select name="costCenterId" className="input" required disabled={lockOrg} defaultValue={initial.costCenterId ?? ''} key={`cc-${deptId}`}><option value="">— เลือก —</option>{ccs.map(opt)}</select></div>
          <div><label className="label">ที่ตั้ง{req}</label><select name="locationId" className="input" required disabled={lockOrg} defaultValue={initial.locationId ?? ''}><option value="">— เลือก —</option>{lk.locations.map(opt)}</select></div>
          <div><label className="label">ผู้ดูแล</label><select name="custodianId" className="input" disabled={lockOrg} defaultValue={initial.custodianId ?? ''}><option value="">— ไม่ระบุ —</option>{lk.users.map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}</select></div>
        </div>
      </section>

      <section className="card card-body">
        <h2 className="mb-1">ข้อมูลทางบัญชี</h2>
        {lockFinance && <p className="mb-3 text-sm text-amber-700">ข้อมูลทางบัญชีแก้ไขไม่ได้หลังขึ้นทะเบียนแล้ว</p>}
        <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <div><label className="label">วันที่ได้มา{req}</label><input type="date" name="acquisitionDate" className="input" required disabled={lockFinance} defaultValue={toDateInput(initial.acquisitionDate)} max={toDateInput(new Date())} /></div>
          <div><label className="label">ราคาทุน (บาท){req}</label><input type="number" step="0.01" min="0" name="cost" className="input" required disabled={lockFinance} defaultValue={initial.cost?.toString()} /></div>
          <div><label className="label">มูลค่าคงเหลือ/ซาก (บาท)</label><input type="number" step="0.01" min="0" name="salvageValue" className="input" disabled={lockFinance} defaultValue={initial.salvageValue?.toString() ?? '1'} /></div>
          <div><label className="label">อายุการใช้งาน (เดือน){req}</label><input type="number" min="1" name="usefulLifeMonths" className="input" required disabled={lockFinance} value={life} onChange={(e) => setLife(Number(e.target.value) || '')} /></div>
          <div><label className="label">วิธีคิดค่าเสื่อม{req}</label><select name="depMethodId" className="input" required disabled={lockFinance} value={dep} onChange={(e) => setDep(Number(e.target.value) || '')}><option value="">— เลือก —</option>{lk.depMethods.map(opt)}</select></div>
        </div>
      </section>

      {!initial.id && (
        <section className="card card-body">
          <h2 className="mb-3">เอกสารแนบ (ใบเสร็จ ใบกำกับภาษี ใบรับประกัน ฯลฯ)</h2>
          <input type="file" name="files" multiple className="text-sm" />
        </section>
      )}

      <div className="flex gap-2">
        <SubmitButton>{initial.id ? 'บันทึกการแก้ไข' : 'บันทึกและส่งขออนุมัติ'}</SubmitButton>
        <a href={initial.id ? `/assets/${initial.id}` : '/assets'} className="btn-secondary">ยกเลิก</a>
      </div>
    </ActionForm>
  );
}
