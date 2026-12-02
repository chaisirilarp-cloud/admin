'use client';
import { useMemo, useState } from 'react';
import { ActionForm, SubmitButton } from './ActionForm';
import { createTransferAction } from '@/actions/transactions';
import { toDateInput } from '@/lib/format';

type L = { id: number; code: string; name: string };
export function TransferForm({ assetId, departments, costCenters, locations, users }: {
  assetId: number; departments: L[]; costCenters: (L & { departmentId: number | null })[]; locations: L[]; users: { id: number; fullName: string; departmentId: number | null }[];
}) {
  const [dept, setDept] = useState<number | ''>('');
  const ccs = useMemo(() => costCenters.filter((c) => !c.departmentId || c.departmentId === dept), [costCenters, dept]);
  const opt = (l: L) => <option key={l.id} value={l.id}>{l.code} - {l.name}</option>;
  return (
    <ActionForm action={createTransferAction} hidden={{ assetId }} className="card card-body space-y-4">
      <h2>2. ปลายทาง</h2>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div><label className="label">แผนกปลายทาง *</label><select name="toDepartmentId" className="input" required value={dept} onChange={(e) => setDept(Number(e.target.value) || '')}><option value="">— เลือก —</option>{departments.map(opt)}</select></div>
        <div><label className="label">ศูนย์ต้นทุนปลายทาง *</label><select name="toCostCenterId" className="input" required key={dept} defaultValue={ccs.length === 1 ? ccs[0].id : ''}><option value="">— เลือก —</option>{ccs.map(opt)}</select></div>
        <div><label className="label">ที่ตั้งปลายทาง *</label><select name="toLocationId" className="input" required defaultValue=""><option value="">— เลือก —</option>{locations.map(opt)}</select></div>
        <div><label className="label">ผู้ดูแลปลายทาง</label><select name="toCustodianId" className="input" defaultValue=""><option value="">— ไม่ระบุ —</option>{users.filter((u) => !dept || u.departmentId === dept).map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}</select></div>
        <div><label className="label">วันที่มีผล *</label><input type="date" name="effectiveDate" className="input" required defaultValue={toDateInput(new Date())} /></div>
        <div><label className="label">เอกสารแนบ</label><input type="file" name="files" multiple className="text-sm" /></div>
        <div className="md:col-span-2"><label className="label">เหตุผลการโอนย้าย *</label><textarea name="reason" className="input" rows={3} required minLength={3} /></div>
      </div>
      <p className="text-sm text-slate-500">ลำดับอนุมัติ: ผู้ร้องขอ → ผู้จัดการแผนกที่รับ → ทีมสินทรัพย์ · ระหว่างรออนุมัติสินทรัพย์จะมีสถานะ “ระหว่างโอนย้าย”</p>
      <SubmitButton>ส่งคำขอโอนย้าย</SubmitButton>
    </ActionForm>
  );
}
