import Link from 'next/link';
import type { MovementType, Prisma } from '@prisma/client';
import { requirePage } from '@/server/session';
import { movementsWithNames } from '@/server/services/reports';
import { Card, PageHeader, FilterBar, Select, Empty, Pagination } from '@/components/ui';
import { MOVEMENT_TYPE, ASSET_STATUS } from '@/lib/labels';
import { fmtDateTime, fmtMoney } from '@/lib/format';

export default async function Movements({ searchParams }: { searchParams: Promise<{ q?: string; type?: string; from?: string; to?: string; page?: string }> }) {
  await requirePage('asset.view');
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page || 1));
  const where: Prisma.AssetMovementWhereInput = {
    ...(sp.type ? { movementType: sp.type as MovementType } : {}),
    ...(sp.q ? { OR: [{ refDocNo: { contains: sp.q, mode: 'insensitive' } }, { asset: { assetNo: { contains: sp.q, mode: 'insensitive' } } }, { asset: { name: { contains: sp.q, mode: 'insensitive' } } }] } : {}),
    ...(sp.from || sp.to ? { movementDate: { ...(sp.from ? { gte: new Date(sp.from) } : {}), ...(sp.to ? { lte: new Date(`${sp.to}T23:59:59`) } : {}) } } : {}),
  };
  const { rows, total } = await movementsWithNames(where, 30, (page - 1) * 30);
  return (
    <>
      <PageHeader title="รายการเคลื่อนไหวสินทรัพย์" subtitle="บันทึกทุกการเปลี่ยนแปลงสถานะ สังกัด และที่ตั้ง (แก้ไขย้อนหลังไม่ได้)" />
      <FilterBar action="/movements">
        <div className="lg:col-span-2"><label className="label">ค้นหา</label><input name="q" className="input" defaultValue={sp.q} placeholder="สินทรัพย์ / เลขที่อ้างอิง" /></div>
        <Select name="type" label="ประเภท" defaultValue={sp.type} options={Object.entries(MOVEMENT_TYPE).map(([id, label]) => ({ id, label }))} />
        <div><label className="label">ตั้งแต่วันที่</label><input type="date" name="from" className="input" defaultValue={sp.from} /></div>
        <div><label className="label">ถึงวันที่</label><input type="date" name="to" className="input" defaultValue={sp.to} /></div>
      </FilterBar>
      <Card bodyClass="overflow-x-auto">
        {rows.length === 0 ? <Empty /> : (
          <table className="table">
            <thead><tr><th>วันที่</th><th>ประเภท</th><th>สินทรัพย์</th><th>สถานะ</th><th>แผนก</th><th>ที่ตั้ง</th><th className="num">จำนวนเงิน</th><th>อ้างอิง</th><th>หมายเหตุ</th><th>โดย</th></tr></thead>
            <tbody>{rows.map((m) => (
              <tr key={m.id}>
                <td className="whitespace-nowrap">{fmtDateTime(m.movementDate)}</td><td>{MOVEMENT_TYPE[m.movementType]}</td>
                <td><Link className="link" href={`/assets/${m.asset.id}`}>{m.asset.assetNo}</Link><div className="text-xs text-slate-500">{m.asset.name}</div></td>
                <td className="text-xs">{m.fromStatus ? ASSET_STATUS[m.fromStatus].label : ''}{m.toStatus ? ` → ${ASSET_STATUS[m.toStatus].label}` : ''}</td>
                <td className="text-xs">{m.fromDept || m.toDept ? `${m.fromDept ?? ''} → ${m.toDept ?? ''}` : ''}</td>
                <td className="text-xs">{m.fromLoc || m.toLoc ? `${m.fromLoc ?? ''} → ${m.toLoc ?? ''}` : ''}</td>
                <td className="num">{m.amount ? fmtMoney(m.amount) : ''}</td><td>{m.refDocNo}</td><td className="text-xs text-slate-600">{m.remark}</td><td>{m.createdBy.fullName}</td>
              </tr>))}</tbody>
          </table>
        )}
        <Pagination page={page} pageSize={30} total={total} params={sp} />
      </Card>
    </>
  );
}
