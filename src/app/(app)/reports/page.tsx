import Link from 'next/link';
import { requirePage } from '@/server/session';
import { assetRegister, summaryBy, disposalReport, transferReport } from '@/server/services/reports';
import { lookups } from '@/server/services/master';
import { Card, PageHeader, Select, Empty } from '@/components/ui';
import { PrintButton } from '@/components/PrintButton';
import { fmtMoney, fmtDate, toDateInput } from '@/lib/format';
import { DISPOSAL_TYPE } from '@/lib/labels';

const TABS = [
  ['summary', 'สรุปตามกลุ่ม'], ['register', 'ทะเบียน & ค่าเสื่อมราคา'], ['disposals', 'จำหน่าย/ตัดบัญชี'], ['transfers', 'โอนย้าย'],
] as const;

type SP = { tab?: string; by?: string; asOf?: string; from?: string; to?: string; departmentId?: string; classId?: string; locationId?: string };

export default async function Reports({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePage('report.view');
  const sp = await searchParams;
  const tab = sp.tab ?? 'summary';
  const asOf = sp.asOf || toDateInput(new Date());
  const qs = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]).toString();
  const lk = await lookups();
  return (
    <>
      <PageHeader title="รายงาน" actions={<><a className="btn-secondary" href={`/api/export/${tab}?${qs}`}>⬇ ส่งออก CSV</a><PrintButton /></>} />
      <div className="no-print mb-4 flex flex-wrap gap-1">
        {TABS.map(([k, l]) => <Link key={k} href={`?tab=${k}`} className={tab === k ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}>{l}</Link>)}
      </div>
      <form method="get" className="no-print card card-body mb-4 grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <input type="hidden" name="tab" value={tab} />
        {tab === 'summary' && <Select name="by" label="จัดกลุ่มตาม" placeholder={false} defaultValue={sp.by ?? 'department'} options={[{ id: 'department', label: 'แผนก' }, { id: 'assetClass', label: 'ประเภทสินทรัพย์' }, { id: 'location', label: 'ที่ตั้ง' }, { id: 'costCenter', label: 'ศูนย์ต้นทุน' }]} />}
        {(tab === 'summary' || tab === 'register') && <div><label className="label">ณ วันที่</label><input type="date" name="asOf" className="input" defaultValue={asOf} /></div>}
        {tab === 'register' && <>
          <Select name="departmentId" label="แผนก" defaultValue={sp.departmentId} options={lk.departments} />
          <Select name="classId" label="ประเภท" defaultValue={sp.classId} options={lk.classes} />
          <Select name="locationId" label="ที่ตั้ง" defaultValue={sp.locationId} options={lk.locations} />
        </>}
        {(tab === 'disposals' || tab === 'transfers') && <>
          <div><label className="label">ตั้งแต่วันที่</label><input type="date" name="from" className="input" defaultValue={sp.from} /></div>
          <div><label className="label">ถึงวันที่</label><input type="date" name="to" className="input" defaultValue={sp.to} /></div>
        </>}
        <button className="btn-primary">แสดงรายงาน</button>
      </form>
      {tab === 'summary' && <Summary by={(sp.by as 'department') ?? 'department'} asOf={asOf} />}
      {tab === 'register' && <Register sp={{ ...sp, asOf }} />}
      {tab === 'disposals' && <Disposals from={sp.from} to={sp.to} />}
      {tab === 'transfers' && <Transfers from={sp.from} to={sp.to} />}
    </>
  );
}

async function Summary({ by, asOf }: { by: 'department' | 'assetClass' | 'location' | 'costCenter'; asOf: string }) {
  const rows = await summaryBy(by, new Date(asOf));
  const t = rows.reduce((s, r) => ({ count: s.count + r.count, cost: s.cost + r.cost, accum: s.accum + r.accum, nbv: s.nbv + r.nbv, monthly: s.monthly + r.monthly }), { count: 0, cost: 0, accum: 0, nbv: 0, monthly: 0 });
  return (
    <Card title={`สรุปสินทรัพย์ ณ วันที่ ${fmtDate(asOf)}`} bodyClass="overflow-x-auto">
      <table className="table">
        <thead><tr><th>กลุ่ม</th><th className="num">จำนวน</th><th className="num">ราคาทุน</th><th className="num">ค่าเสื่อมสะสม</th><th className="num">มูลค่าตามบัญชี</th><th className="num">ค่าเสื่อม/เดือน</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.key}><td>{r.label}</td><td className="num">{r.count}</td><td className="num">{fmtMoney(r.cost)}</td><td className="num">{fmtMoney(r.accum)}</td><td className="num">{fmtMoney(r.nbv)}</td><td className="num">{fmtMoney(r.monthly)}</td></tr>)}</tbody>
        <tfoot className="border-t-2 font-semibold"><tr><td className="px-3 py-2">รวม</td><td className="num px-3">{t.count}</td><td className="num px-3">{fmtMoney(t.cost)}</td><td className="num px-3">{fmtMoney(t.accum)}</td><td className="num px-3">{fmtMoney(t.nbv)}</td><td className="num px-3">{fmtMoney(t.monthly)}</td></tr></tfoot>
      </table>
    </Card>
  );
}

async function Register({ sp }: { sp: SP }) {
  const r = await assetRegister(sp);
  return (
    <Card title={`ทะเบียนสินทรัพย์และค่าเสื่อมราคา ณ วันที่ ${fmtDate(r.asOf)} (${r.rows.length} รายการ)`} bodyClass="overflow-x-auto">
      {r.rows.length === 0 ? <Empty /> : (
        <table className="table">
          <thead><tr><th>เลขที่</th><th>ชื่อ</th><th>แผนก</th><th>วันที่ได้มา</th><th>วิธี</th><th className="num">ราคาทุน</th><th className="num">ค่าเสื่อม/เดือน</th><th className="num">ค่าเสื่อมสะสม</th><th className="num">มูลค่าตามบัญชี</th></tr></thead>
          <tbody>{r.rows.map((a) => <tr key={a.id}><td><Link className="link" href={`/assets/${a.id}`}>{a.assetNo}</Link></td><td>{a.name}</td><td>{a.department.name}</td><td className="whitespace-nowrap">{fmtDate(a.acquisitionDate)}</td><td>{a.depMethod.code}</td><td className="num">{fmtMoney(a.cost)}</td><td className="num">{fmtMoney(a.dep.monthlyDep)}</td><td className="num">{fmtMoney(a.dep.accumDep)}</td><td className="num">{fmtMoney(a.dep.bookValue)}</td></tr>)}</tbody>
          <tfoot className="border-t-2 font-semibold"><tr><td className="px-3 py-2" colSpan={5}>รวม</td><td className="num px-3">{fmtMoney(r.total.cost)}</td><td /><td className="num px-3">{fmtMoney(r.total.accum)}</td><td className="num px-3">{fmtMoney(r.total.nbv)}</td></tr></tfoot>
        </table>
      )}
    </Card>
  );
}

async function Disposals({ from, to }: { from?: string; to?: string }) {
  const r = await disposalReport(from, to);
  return (
    <Card title={`รายงานการจำหน่าย/ตัดบัญชี (อนุมัติแล้ว) ${from ? fmtDate(from) : ''} – ${to ? fmtDate(to) : ''}`} bodyClass="overflow-x-auto">
      {r.rows.length === 0 ? <Empty /> : (
        <table className="table">
          <thead><tr><th>เลขที่</th><th>วันที่</th><th>ประเภท</th><th>สินทรัพย์</th><th className="num">ราคาทุน</th><th className="num">มูลค่าตามบัญชี</th><th className="num">ราคาขาย</th><th className="num">กำไร(ขาดทุน)</th></tr></thead>
          <tbody>{r.rows.map((x) => <tr key={x.id}><td><Link className="link" href={`/disposals/${x.id}`}>{x.docNo}</Link></td><td>{fmtDate(x.disposalDate)}</td><td>{DISPOSAL_TYPE[x.disposalType]}</td><td>{x.asset.assetNo} {x.asset.name}</td><td className="num">{fmtMoney(x.cost)}</td><td className="num">{fmtMoney(x.bookValue)}</td><td className="num">{fmtMoney(x.saleAmount)}</td><td className="num">{fmtMoney(x.gainLoss)}</td></tr>)}</tbody>
          <tfoot className="border-t-2 font-semibold"><tr><td className="px-3 py-2" colSpan={4}>รวม</td><td className="num px-3">{fmtMoney(r.total.cost)}</td><td className="num px-3">{fmtMoney(r.total.nbv)}</td><td className="num px-3">{fmtMoney(r.total.sale)}</td><td className="num px-3">{fmtMoney(r.total.gl)}</td></tr></tfoot>
        </table>
      )}
    </Card>
  );
}

async function Transfers({ from, to }: { from?: string; to?: string }) {
  const r = await transferReport(from, to);
  return (
    <Card title={`รายงานการโอนย้ายที่เสร็จสมบูรณ์ (${r.total} รายการ)`} bodyClass="overflow-x-auto">
      {r.rows.length === 0 ? <Empty /> : (
        <table className="table">
          <thead><tr><th>วันที่</th><th>เลขที่เอกสาร</th><th>สินทรัพย์</th><th>แผนก</th><th>ที่ตั้ง</th><th>เหตุผล</th></tr></thead>
          <tbody>{r.rows.map((m) => <tr key={m.id}><td>{fmtDate(m.movementDate)}</td><td>{m.refDocNo}</td><td>{m.asset.assetNo} {m.asset.name}</td><td>{m.fromDept} → {m.toDept}</td><td>{m.fromLoc} → {m.toLoc}</td><td className="text-xs">{m.remark}</td></tr>)}</tbody>
        </table>
      )}
    </Card>
  );
}
