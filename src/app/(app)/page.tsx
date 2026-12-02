import Link from 'next/link';
import { requirePage } from '@/server/session';
import { dashboard } from '@/server/services/reports';
import { myInbox } from '@/server/services/approvals';
import { Card, PageHeader, Stat, HBar, AssetStatusBadge, Empty } from '@/components/ui';
import { fmtMoney, fmtInt, fmtDateTime } from '@/lib/format';
import { MOVEMENT_TYPE, DOC_TYPE } from '@/lib/labels';

export default async function Dashboard() {
  const actor = await requirePage();
  const [d, inbox] = await Promise.all([dashboard(), myInbox(actor)]);
  const pendingAll = d.pending.create + d.pending.transfer + d.pending.disposal;
  return (
    <>
      <PageHeader title="แดชบอร์ดภาพรวม" subtitle={`สวัสดี ${actor.fullName} · ข้อมูล ณ ${fmtDateTime(new Date())}`} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="สินทรัพย์ในทะเบียน" value={fmtInt(d.onBookCount)} hint="ไม่รวมที่จำหน่าย/ตัดบัญชีแล้ว" />
        <Stat label="ราคาทุนรวม (บาท)" value={fmtMoney(d.totalCost)} tone="brand" />
        <Stat label="มูลค่าตามบัญชีสุทธิ (บาท)" value={fmtMoney(d.totalNbv)} tone="emerald" hint={`ค่าเสื่อมสะสม ${fmtMoney(d.totalCost - d.totalNbv)}`} />
        <Stat label="เอกสารรออนุมัติ (ทั้งระบบ)" value={fmtInt(pendingAll)} tone="amber" hint={`สร้าง ${d.pending.create} · โอน ${d.pending.transfer} · จำหน่าย ${d.pending.disposal} · นับเปิดอยู่ ${d.openCounts}`} />
      </div>

      {inbox.length > 0 && (
        <Card title={`งานรออนุมัติของคุณ (${inbox.length})`} className="mt-4" actions={<Link className="link text-sm" href="/approvals">ดูทั้งหมด →</Link>}>
          <ul className="divide-y divide-slate-100">
            {inbox.slice(0, 5).map((i) => (
              <li key={`${i.docType}-${i.docId}`} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span><span className="badge mr-2 bg-amber-100 text-amber-800">{DOC_TYPE[i.docType]}</span><Link className="link" href={i.href}>{i.docNo}</Link> {i.title}</span>
                <span className="text-slate-500">{i.stepName}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card title="สถานะสินทรัพย์">
          <ul className="space-y-2">
            {d.byStatus.sort((a, b) => b.count - a.count).map((s) => (
              <li key={s.status} className="flex items-center justify-between text-sm">
                <Link href={`/assets?status=${s.status}`}><AssetStatusBadge s={s.status} /></Link>
                <span className="tabular-nums text-slate-600">{fmtInt(s.count)} รายการ</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="ราคาทุนตามประเภทสินทรัพย์">
          <HBar rows={d.byClass.map((c) => ({ label: c.label, value: c.cost, sub: `${c.count} รายการ` }))} valueLabel={(v) => fmtMoney(v)} />
        </Card>
        <Card title="จำนวนสินทรัพย์ตามแผนก">
          <HBar rows={d.byDept.map((c) => ({ label: c.label, value: c.count }))} valueLabel={(v) => `${v} รายการ`} />
        </Card>
      </div>

      <Card title="ความเคลื่อนไหวล่าสุด" className="mt-4" bodyClass="overflow-x-auto" actions={<Link className="link text-sm" href="/movements">ดูทั้งหมด →</Link>}>
        {d.recent.length === 0 ? <Empty /> : (
          <table className="table">
            <thead><tr><th>วันที่</th><th>ประเภท</th><th>สินทรัพย์</th><th>รายละเอียด</th><th>อ้างอิง</th><th>โดย</th></tr></thead>
            <tbody>
              {d.recent.map((m) => (
                <tr key={m.id}>
                  <td className="whitespace-nowrap">{fmtDateTime(m.movementDate)}</td>
                  <td>{MOVEMENT_TYPE[m.movementType]}</td>
                  <td><Link className="link" href={`/assets/${m.asset.id}`}>{m.asset.assetNo}</Link> <span className="text-slate-500">{m.asset.name}</span></td>
                  <td className="text-slate-600">{m.fromLoc || m.toLoc ? `${m.fromLoc ?? '-'} → ${m.toLoc ?? '-'}` : m.remark}</td>
                  <td>{m.refDocNo}</td>
                  <td>{m.createdBy.fullName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
