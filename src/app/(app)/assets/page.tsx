import Link from 'next/link';
import { requirePage } from '@/server/session';
import { listAssets, type AssetFilter } from '@/server/services/assets';
import { lookups } from '@/server/services/master';
import { Card, PageHeader, FilterBar, Select, Pagination, AssetStatusBadge, Empty } from '@/components/ui';
import { fmtMoney, fmtDate } from '@/lib/format';
import { ASSET_STATUS } from '@/lib/labels';
import { can } from '@/server/actor';

export default async function AssetsPage({ searchParams }: { searchParams: Promise<AssetFilter> }) {
  const actor = await requirePage('asset.view');
  const sp = await searchParams;
  const [data, lk] = await Promise.all([listAssets(sp), lookups()]);
  const qs = new URLSearchParams(Object.entries(sp).filter(([k, v]) => v && k !== 'page') as [string, string][]).toString();
  return (
    <>
      <PageHeader title="ทะเบียนสินทรัพย์" subtitle={`พบ ${data.total.toLocaleString('th-TH')} รายการ · ราคาทุนรวม ${fmtMoney(data.sumCost)} บาท`}
        actions={<>
          <a className="btn-secondary" href={`/api/export/assets?${qs}`}>⬇ ส่งออก CSV</a>
          {can(actor, 'asset.create') && <Link className="btn-primary" href="/assets/new">+ บันทึกสินทรัพย์ใหม่</Link>}
        </>} />
      <FilterBar action="/assets">
        <div className="lg:col-span-2"><label className="label">ค้นหา</label><input name="q" className="input" defaultValue={sp.q} placeholder="เลขที่, ชื่อ, ครุภัณฑ์, ซีเรียล, ยี่ห้อ" /></div>
        <Select name="status" label="สถานะ" defaultValue={sp.status} options={Object.entries(ASSET_STATUS).map(([id, v]) => ({ id, label: v.label }))} />
        <Select name="classId" label="ประเภท" defaultValue={sp.classId} options={lk.classes} />
        <Select name="departmentId" label="แผนก" defaultValue={sp.departmentId} options={lk.departments} />
        <Select name="locationId" label="ที่ตั้ง" defaultValue={sp.locationId} options={lk.locations} />
        <Select name="costCenterId" label="ศูนย์ต้นทุน" defaultValue={sp.costCenterId} options={lk.costCenters} />
      </FilterBar>
      <Card bodyClass="overflow-x-auto">
        {data.rows.length === 0 ? <Empty /> : (
          <table className="table">
            <thead><tr><th>เลขที่สินทรัพย์</th><th>ชื่อ</th><th>ประเภท</th><th>แผนก</th><th>ที่ตั้ง</th><th>ผู้ดูแล</th><th>วันที่ได้มา</th><th className="num">ราคาทุน</th><th className="num">มูลค่าตามบัญชี</th><th>สถานะ</th></tr></thead>
            <tbody>
              {data.rows.map((a) => (
                <tr key={a.id}>
                  <td className="whitespace-nowrap"><Link className="link" href={`/assets/${a.id}`}>{a.assetNo}</Link>{a.inventoryNo && <div className="text-xs text-slate-500">{a.inventoryNo}</div>}</td>
                  <td>{a.name}{(a.brand || a.model) && <div className="text-xs text-slate-500">{[a.brand, a.model].filter(Boolean).join(' ')}</div>}</td>
                  <td>{a.assetClass.name}</td>
                  <td>{a.department.name}</td>
                  <td>{a.location.name}</td>
                  <td>{a.custodian?.fullName ?? '-'}</td>
                  <td className="whitespace-nowrap">{fmtDate(a.acquisitionDate)}</td>
                  <td className="num">{fmtMoney(a.cost)}</td>
                  <td className="num">{fmtMoney(a.dep.bookValue)}</td>
                  <td><AssetStatusBadge s={a.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Pagination page={data.page} pageSize={data.pageSize} total={data.total} params={sp as Record<string, string>} />
      </Card>
    </>
  );
}
