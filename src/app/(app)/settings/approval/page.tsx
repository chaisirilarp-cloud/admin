import Link from 'next/link';
import type { DocType } from '@prisma/client';
import { requirePage } from '@/server/session';
import { prisma } from '@/lib/db';
import { PageHeader, Card, Badge } from '@/components/ui';
import { ActionForm, SubmitButton } from '@/components/ActionForm';
import { saveMatrixAction } from '@/actions/admin';
import { DOC_TYPE, APPROVER_SCOPE } from '@/lib/labels';
import { fmtMoney } from '@/lib/format';

export default async function ApprovalMatrixPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  await requirePage('settings.manage');
  const { edit } = await searchParams;
  const [rows, roles] = await Promise.all([
    prisma.approvalMatrix.findMany({ include: { role: true }, orderBy: [{ docType: 'asc' }, { stepNo: 'asc' }] }),
    prisma.role.findMany({ orderBy: { name: 'asc' } }),
  ]);
  const e = edit ? rows.find((r) => r.id === Number(edit)) : undefined;
  return (
    <>
      <PageHeader title="ลำดับการอนุมัติ (Approval Matrix)" subtitle={<Link className="link" href="/settings">← กลับหน้าตั้งค่า</Link>} />
      <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
        ขั้นที่ 0 คือผู้ร้องขอเสมอ · ผู้ร้องขออนุมัติเอกสารของตนเองไม่ได้ · ปรับลำดับได้เมื่อไม่มีเอกสารประเภทนั้นค้างอนุมัติ · “วงเงินขั้นต่ำ” = ขั้นนี้ใช้เฉพาะเอกสารที่มีราคาทุน ≥ วงเงิน
      </div>
      {(Object.keys(DOC_TYPE) as DocType[]).map((t) => (
        <Card key={t} title={DOC_TYPE[t]} className="mb-4" bodyClass="overflow-x-auto">
          <table className="table">
            <thead><tr><th>ขั้น</th><th>ชื่อขั้น</th><th>บทบาทผู้อนุมัติ</th><th>ขอบเขต</th><th className="num">วงเงินขั้นต่ำ</th><th>สถานะ</th><th></th></tr></thead>
            <tbody>{rows.filter((r) => r.docType === t).map((r) => (
              <tr key={r.id} className={r.isActive ? '' : 'opacity-50'}>
                <td>{r.stepNo}</td><td>{r.stepName}</td><td>{r.role.name}</td><td>{APPROVER_SCOPE[r.scope]}</td>
                <td className="num">{r.minAmount ? fmtMoney(r.minAmount) : '-'}</td>
                <td>{r.isActive ? <Badge className="bg-emerald-100 text-emerald-800">ใช้งาน</Badge> : <Badge className="bg-slate-200">ปิด</Badge>}</td>
                <td><Link className="btn-secondary btn-sm" href={`?edit=${r.id}`}>แก้ไข</Link></td>
              </tr>))}</tbody>
          </table>
        </Card>
      ))}
      <Card title={e ? `แก้ไขขั้น ${DOC_TYPE[e.docType]} #${e.stepNo}` : 'เพิ่มขั้นอนุมัติ'}>
        <ActionForm action={saveMatrixAction} hidden={{ id: e?.id ?? 0 }} className="grid grid-cols-1 gap-3 md:grid-cols-4" key={e?.id ?? 'new'}>
          <div><label className="label">ประเภทเอกสาร</label><select name="docType" className="input" defaultValue={e?.docType ?? 'ASSET_CREATE'}>{Object.entries(DOC_TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <div><label className="label">ลำดับขั้น</label><input name="stepNo" type="number" min={1} className="input" required defaultValue={e?.stepNo} /></div>
          <div className="md:col-span-2"><label className="label">ชื่อขั้น</label><input name="stepName" className="input" required defaultValue={e?.stepName} /></div>
          <div><label className="label">บทบาท</label><select name="roleId" className="input" defaultValue={e?.roleId}>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></div>
          <div><label className="label">ขอบเขต</label><select name="scope" className="input" defaultValue={e?.scope ?? 'ANY'}>{Object.entries(APPROVER_SCOPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <div><label className="label">วงเงินขั้นต่ำ (บาท)</label><input name="minAmount" type="number" step="0.01" min={0} className="input" defaultValue={e?.minAmount?.toString() ?? ''} /></div>
          <label className="flex items-center gap-2 pt-6 text-sm"><input type="checkbox" name="isActive" defaultChecked={e?.isActive ?? true} /> ใช้งาน</label>
          <div className="flex gap-2 md:col-span-4"><SubmitButton>บันทึก</SubmitButton>{e && <Link className="btn-secondary" href="/settings/approval">ยกเลิก</Link>}</div>
        </ActionForm>
      </Card>
    </>
  );
}
