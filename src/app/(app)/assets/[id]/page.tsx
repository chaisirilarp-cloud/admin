import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requirePage } from '@/server/session';
import { getAsset } from '@/server/services/assets';
import { movementsWithNames } from '@/server/services/reports';
import { prisma } from '@/lib/db';
import { can } from '@/server/actor';
import { depreciationSchedule } from '@/lib/depreciation';
import { Card, PageHeader, KeyVal, AssetStatusBadge, DocStatusBadge } from '@/components/ui';
import { ApprovalPanel } from '@/components/ApprovalPanel';
import { Attachments } from '@/components/Attachments';
import { ActionForm, SubmitButton } from '@/components/ActionForm';
import { changeStatusAction, resubmitAssetAction } from '@/actions/assets';
import { fmtMoney, fmtDate, fmtDateTime } from '@/lib/format';
import { MOVEMENT_TYPE, ASSET_STATUS, DISPOSAL_TYPE } from '@/lib/labels';

export default async function AssetDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }> }) {
  const actor = await requirePage('asset.view');
  const id = Number((await params).id);
  const a = await getAsset(id);
  if (!a) notFound();
  const { created } = await searchParams;
  const [moves, transfers, disposals, logs, image] = await Promise.all([
    movementsWithNames({ assetId: id }, 100),
    prisma.assetTransfer.findMany({ where: { assetId: id }, orderBy: { id: 'desc' } }),
    prisma.assetDisposal.findMany({ where: { assetId: id }, orderBy: { id: 'desc' } }),
    can(actor, 'audit.view') ? prisma.auditLog.findMany({ where: { entityType: 'Asset', entityId: String(id) }, include: { user: { select: { fullName: true } } }, orderBy: { id: 'desc' }, take: 30 }) : [],
    a.imageAttachmentId ? prisma.attachment.findUnique({ where: { id: a.imageAttachmentId } }) : null,
  ]);
  const schedule = depreciationSchedule({ cost: Number(a.cost), salvageValue: Number(a.salvageValue), usefulLifeMonths: a.usefulLifeMonths, acquisitionDate: a.acquisitionDate, methodCode: a.depMethod.code });
  const draft = a.status === 'DRAFT' || a.status === 'REJECTED';
  const final = a.status === 'DISPOSED' || a.status === 'WRITTEN_OFF';
  const editable = !final && !['IN_TRANSFER', 'PENDING_DISPOSAL'].includes(a.status) && (can(actor, 'asset.edit') || (draft && a.createdById === actor.id));
  const transactable = ['ACTIVE', 'UNDER_REPAIR'].includes(a.status);

  return (
    <>
      {created && <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">บันทึกสินทรัพย์ <b>{a.assetNo}</b> เรียบร้อย และส่งเข้าสู่ขั้นตอนการอนุมัติแล้ว</div>}
      <PageHeader title={`${a.assetNo} · ${a.name}`} subtitle={<span className="inline-flex items-center gap-2"><AssetStatusBadge s={a.status} /> {a.assetClass.name}{a.category ? ` / ${a.category.name}` : ''}</span>}
        actions={<>
          {editable && <Link className="btn-secondary" href={`/assets/${a.id}/edit`}>แก้ไข</Link>}
          {transactable && can(actor, 'transfer.create') && <Link className="btn-secondary" href={`/transfers/new?assetId=${a.id}`}>⇄ โอนย้าย</Link>}
          {['ACTIVE', 'UNDER_REPAIR', 'LOST'].includes(a.status) && can(actor, 'disposal.create') && <Link className="btn-secondary" href={`/disposals/new?assetId=${a.id}`}>⊘ จำหน่าย/ตัดบัญชี</Link>}
          <Link className="btn-secondary" href={`/assets/${a.id}/label`} target="_blank">🏷 พิมพ์ป้าย</Link>
        </>} />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card title="ข้อมูลสินทรัพย์">
            <div className="flex flex-col gap-5 sm:flex-row">
              {image && <img src={`/api/attachments/${image.id}`} alt={a.name} className="h-40 w-40 shrink-0 rounded-lg border object-cover" />}
              <KeyVal items={[
                ['หมายเลขครุภัณฑ์', a.inventoryNo], ['หมายเลขซีเรียล', a.serialNo], ['ยี่ห้อ / รุ่น', [a.brand, a.model].filter(Boolean).join(' / ') || '-'],
                ['บริษัท', a.company.name], ['แผนก', `${a.department.code} - ${a.department.name}`], ['ศูนย์ต้นทุน', `${a.costCenter.code} - ${a.costCenter.name}`],
                ['ที่ตั้ง', `${a.location.code} - ${a.location.name}`], ['ผู้ดูแล', a.custodian?.fullName ?? '-'], ['ผู้บันทึก', `${a.createdBy.fullName} (${fmtDate(a.createdAt)})`],
                ['รายละเอียด', a.description],
              ]} />
            </div>
          </Card>
          <Card title="ข้อมูลทางบัญชีและค่าเสื่อมราคา">
            <KeyVal cols={4} items={[
              ['วันที่ได้มา', fmtDate(a.acquisitionDate)], ['ราคาทุน', `${fmtMoney(a.cost)} บาท`], ['มูลค่าซาก', `${fmtMoney(a.salvageValue)} บาท`],
              ['อายุการใช้งาน', `${a.usefulLifeMonths} เดือน (${(a.usefulLifeMonths / 12).toFixed(1)} ปี)`], ['วิธีคิดค่าเสื่อม', a.depMethod.name],
              ['ค่าเสื่อมต่อเดือน (ล่าสุด)', fmtMoney(a.dep.monthlyDep)], ['ค่าเสื่อมสะสม ณ วันนี้', fmtMoney(a.dep.accumDep)],
              ['มูลค่าตามบัญชี ณ วันนี้', <b key="nbv" className="text-emerald-700">{fmtMoney(a.dep.bookValue)}</b>],
            ]} />
            {a.depMethod.code !== 'NONE' && !final && (
              <details className="mt-4">
                <summary className="cursor-pointer text-sm text-brand-600">ตารางค่าเสื่อมราคารายปี</summary>
                <div className="mt-2 max-h-72 overflow-auto">
                  <table className="table"><thead><tr><th>ปี</th><th className="num">ค่าเสื่อมในปี</th><th className="num">ค่าเสื่อมสะสม</th><th className="num">มูลค่าตามบัญชีสิ้นปี</th></tr></thead>
                    <tbody>{schedule.map((r) => <tr key={r.year}><td>{r.year + 543}</td><td className="num">{fmtMoney(r.dep)}</td><td className="num">{fmtMoney(r.accum)}</td><td className="num">{fmtMoney(r.nbv)}</td></tr>)}</tbody></table>
                </div>
              </details>
            )}
          </Card>
          <Card title="ประวัติความเคลื่อนไหว" bodyClass="overflow-x-auto">
            <table className="table">
              <thead><tr><th>วันที่</th><th>ประเภท</th><th>สถานะ</th><th>แผนก</th><th>ที่ตั้ง</th><th>อ้างอิง</th><th>หมายเหตุ</th><th>โดย</th></tr></thead>
              <tbody>{moves.rows.map((m) => (
                <tr key={m.id}>
                  <td className="whitespace-nowrap">{fmtDateTime(m.movementDate)}</td><td>{MOVEMENT_TYPE[m.movementType]}</td>
                  <td className="whitespace-nowrap text-xs">{m.fromStatus ? ASSET_STATUS[m.fromStatus].label : ''}{m.toStatus ? ` → ${ASSET_STATUS[m.toStatus].label}` : ''}</td>
                  <td className="text-xs">{m.fromDept || m.toDept ? `${m.fromDept ?? ''} → ${m.toDept ?? ''}` : ''}</td>
                  <td className="text-xs">{m.fromLoc || m.toLoc ? `${m.fromLoc ?? ''} → ${m.toLoc ?? ''}` : ''}</td>
                  <td>{m.refDocNo}</td><td className="text-xs text-slate-600">{m.remark}</td><td>{m.createdBy.fullName}</td>
                </tr>))}</tbody>
            </table>
          </Card>
          {(transfers.length > 0 || disposals.length > 0) && (
            <Card title="เอกสารที่เกี่ยวข้อง">
              <ul className="space-y-1 text-sm">
                {transfers.map((t) => <li key={`t${t.id}`}>⇄ <Link className="link" href={`/transfers/${t.id}`}>{t.docNo}</Link> โอนย้าย · {fmtDate(t.requestDate)} <DocStatusBadge s={t.status} /></li>)}
                {disposals.map((d) => <li key={`d${d.id}`}>⊘ <Link className="link" href={`/disposals/${d.id}`}>{d.docNo}</Link> {DISPOSAL_TYPE[d.disposalType]} · {fmtDate(d.requestDate)} <DocStatusBadge s={d.status} /></li>)}
              </ul>
            </Card>
          )}
          {logs.length > 0 && (
            <Card title="Audit Log ของสินทรัพย์นี้">
              <ul className="space-y-1.5 text-sm">
                {logs.map((l) => <li key={String(l.id)}><span className="text-slate-500">{fmtDateTime(l.occurredAt)}</span> · <b>{l.action}</b> · {l.user?.fullName ?? 'ระบบ'} — {l.summary}</li>)}
              </ul>
            </Card>
          )}
        </div>
        <div className="space-y-4">
          {(a.createStatus === 'PENDING' || draft) && (
            <ApprovalPanel returnTo={`/assets/${a.id}`} actor={actor} docType="ASSET_CREATE" docId={a.id} amount={Number(a.cost)} currentStep={a.createStep} isPending={a.status === 'DRAFT'}
              ctx={{ requesterId: a.createdById ?? 0, assetDepartmentId: a.departmentId }} />
          )}
          {a.status === 'REJECTED' && (a.createdById === actor.id || can(actor, 'asset.edit')) && (
            <Card title="คำขอไม่ได้รับอนุมัติ">
              <p className="mb-3 text-sm text-slate-600">แก้ไขข้อมูลตามความเห็นผู้อนุมัติ แล้วส่งขออนุมัติใหม่</p>
              <ActionForm action={resubmitAssetAction} hidden={{ id: a.id }}><SubmitButton>ส่งขออนุมัติใหม่</SubmitButton></ActionForm>
            </Card>
          )}
          {['ACTIVE', 'UNDER_REPAIR', 'LOST'].includes(a.status) && can(actor, 'asset.status') && (
            <Card title="เปลี่ยนสถานะ">
              <ActionForm action={changeStatusAction} hidden={{ id: a.id }} className="space-y-3" resetOnSuccess>
                <select name="toStatus" className="input" required defaultValue="">
                  <option value="" disabled>— เลือกสถานะใหม่ —</option>
                  {(['ACTIVE', 'UNDER_REPAIR', 'LOST'] as const).filter((s) => s !== a.status).map((s) => <option key={s} value={s}>{ASSET_STATUS[s].label}</option>)}
                </select>
                <textarea name="remark" className="input" rows={2} placeholder="เหตุผล / รายละเอียด" required />
                <SubmitButton className="btn-secondary">บันทึกสถานะ</SubmitButton>
              </ActionForm>
            </Card>
          )}
          <Attachments actor={actor} entityType="ASSET" entityId={a.id} readOnly={final} />
        </div>
      </div>
    </>
  );
}
