import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { CountResult } from '@prisma/client';
import { requirePage } from '@/server/session';
import { reconcile } from '@/server/services/counts';
import { can } from '@/server/actor';
import { Card, PageHeader, Stat, Badge, KeyVal, AssetStatusBadge } from '@/components/ui';
import { ActionForm, SubmitButton } from '@/components/ActionForm';
import { ScanForm } from '@/components/ScanForm';
import { Attachments } from '@/components/Attachments';
import { setResultAction, closeCountAction, cancelCountAction } from '@/actions/counts';
import { COUNT_RESULT, COUNT_STATUS } from '@/lib/labels';
import { fmtDate, fmtDateTime, fmtMoney } from '@/lib/format';

export default async function CountDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ filter?: string }> }) {
  const actor = await requirePage('count.view');
  const data = await reconcile(Number((await params).id));
  if (!data) notFound();
  const { header: h, summary: s } = data;
  const { filter } = await searchParams;
  const open = h.status === 'OPEN';
  const rows = filter ? h.details.filter((d) => d.result === filter) : h.details;
  const canScan = open && can(actor, 'count.scan');
  return (
    <>
      <PageHeader title={`${h.docNo} · ${h.roundName}`} subtitle={<span className="inline-flex items-center gap-2"><Badge className={COUNT_STATUS[h.status].color}>{COUNT_STATUS[h.status].label}</Badge> {h.location.name} · นับวันที่ {fmtDate(h.countDate)} · เปิดโดย {h.createdBy.fullName}</span>}
        actions={<a className="btn-secondary" href={`/api/export/count?id=${h.id}`}>⬇ ส่งออกผลการนับ CSV</a>} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <Stat label="ตามทะเบียน" value={s.bookCount} hint={fmtMoney(s.bookCost)} />
        <Stat label="พบ" value={s.found} tone="emerald" />
        <Stat label="พบ-ชำรุด" value={s.damaged} tone="amber" />
        <Stat label="พบผิดที่ตั้ง" value={s.wrongLocation} tone="brand" />
        <Stat label="ไม่พบ" value={s.notFound} tone="rose" hint={`NBV ${fmtMoney(s.notFoundNbv)}`} />
        <Stat label="ยังไม่นับ" value={s.pending} />
        <Stat label="ผลต่าง (นับได้-ทะเบียน)" value={s.variance} tone={s.variance === 0 ? 'emerald' : 'rose'} hint={`ความคืบหน้า ${s.progress}%`} />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          {canScan && <Card title="สแกน / บันทึกผลการนับ"><ScanForm headerId={h.id} /></Card>}
          <Card title="รายการตรวจนับ" bodyClass="overflow-x-auto" actions={
            <div className="flex flex-wrap gap-1 text-xs">
              <Link className={`badge ${!filter ? 'bg-brand-600 text-white' : 'bg-slate-100'}`} href="?">ทั้งหมด</Link>
              {(Object.keys(COUNT_RESULT) as CountResult[]).map((r) => <Link key={r} href={`?filter=${r}`} className={`badge ${filter === r ? 'bg-brand-600 text-white' : COUNT_RESULT[r].color}`}>{COUNT_RESULT[r].label}</Link>)}
            </div>}>
            <table className="table">
              <thead><tr><th>สินทรัพย์</th><th>ที่ตั้งตามทะเบียน</th><th>สถานะทะเบียน</th><th>ผลการนับ</th><th>สแกนเมื่อ</th><th>ตำแหน่ง/หมายเหตุ</th>{canScan && <th className="no-print">ระบุผล</th>}</tr></thead>
              <tbody>{rows.map((d) => (
                <tr key={d.id}>
                  <td><Link className="link" href={`/assets/${d.assetId}`}>{d.asset.assetNo}</Link><div className="text-xs text-slate-500">{d.asset.name}</div></td>
                  <td className="text-xs">{d.asset.location.name}{!d.expected && <div className="text-sky-700">ไม่อยู่ในรายการของรอบนี้</div>}</td>
                  <td><AssetStatusBadge s={d.asset.status} /></td>
                  <td><Badge className={COUNT_RESULT[d.result].color}>{COUNT_RESULT[d.result].label}</Badge>{d.imageAttachmentId && <a className="ml-1" href={`/api/attachments/${d.imageAttachmentId}`} target="_blank">🖼</a>}</td>
                  <td className="whitespace-nowrap text-xs">{d.scannedAt ? `${fmtDateTime(d.scannedAt)} · ${d.scannedBy?.fullName ?? ''}` : '-'}</td>
                  <td className="text-xs">{[d.position, d.remark].filter(Boolean).join(' · ')}</td>
                  {canScan && <td className="no-print">{d.expected && (
                    <ActionForm action={setResultAction} hidden={{ detailId: d.id }} className="flex gap-1">
                      <select name="result" className="input w-28 min-w-[7rem] py-1 text-xs" defaultValue={d.result === 'PENDING' ? 'FOUND' : d.result}>
                        <option value="FOUND">พบ</option><option value="FOUND_DAMAGED">พบ-ชำรุด</option><option value="NOT_FOUND">ไม่พบ</option>
                      </select>
                      <SubmitButton className="btn-secondary btn-sm">✓</SubmitButton>
                    </ActionForm>)}</td>}
                </tr>))}</tbody>
            </table>
          </Card>
        </div>
        <div className="space-y-4">
          <Card title="ข้อมูลรอบการนับ"><KeyVal cols={2} items={[['ปีบัญชี', h.fiscalYear], ['ที่ตั้ง', `${h.location.code} - ${h.location.name}`], ['ปิดรอบเมื่อ', fmtDateTime(h.closedAt)], ['หมายเหตุ', <span key="r" className="whitespace-pre-line">{h.remark}</span>]]} /></Card>
          {open && can(actor, 'count.manage') && (
            <Card title="ปิดรอบและกระทบยอด">
              <ActionForm action={closeCountAction} hidden={{ headerId: h.id }} className="space-y-2 text-sm" confirm="ยืนยันปิดรอบการนับ? รายการที่ยังไม่นับจะถูกบันทึกเป็น 'ไม่พบ' และแก้ไขผลไม่ได้อีก">
                <p className="text-slate-600">รายการที่ยังไม่นับ ({s.pending}) จะถูกบันทึกเป็น “ไม่พบ”</p>
                <label className="flex gap-2"><input type="checkbox" name="markNotFoundAsLost" /> เปลี่ยนสถานะรายการที่ไม่พบเป็น “สูญหาย”</label>
                <label className="flex gap-2"><input type="checkbox" name="relocateWrongLocation" defaultChecked /> ปรับที่ตั้งในทะเบียนของรายการที่พบผิดที่ตั้ง</label>
                <label className="flex gap-2"><input type="checkbox" name="markDamagedAsRepair" /> เปลี่ยนรายการที่พบชำรุดเป็น “ซ่อมแซม”</label>
                <textarea name="remark" className="input" rows={2} placeholder="สรุปผล/หมายเหตุการปิดรอบ" />
                <p className="text-xs text-slate-500">สินทรัพย์ที่สถานะ “สูญหาย” แต่พบในการนับ จะถูกเปลี่ยนกลับเป็น “ใช้งาน” อัตโนมัติ</p>
                <SubmitButton>ปิดรอบการนับ</SubmitButton>
              </ActionForm>
              <ActionForm action={cancelCountAction} hidden={{ headerId: h.id }} className="mt-3 border-t pt-3" confirm="ยกเลิกรอบการนับนี้?">
                <SubmitButton className="btn-secondary btn-sm text-rose-600">ยกเลิกรอบการนับ</SubmitButton>
              </ActionForm>
            </Card>
          )}
          {s.notFound > 0 && !open && can(actor, 'disposal.create') && (
            <Card title="ดำเนินการต่อ"><p className="text-sm text-slate-600">สินทรัพย์ที่ไม่พบสามารถขอตัดบัญชีได้จากหน้ารายละเอียดสินทรัพย์ → “จำหน่าย/ตัดบัญชี”</p></Card>
          )}
          <Attachments actor={actor} entityType="COUNT" entityId={h.id} readOnly={!open} />
        </div>
      </div>
    </>
  );
}
