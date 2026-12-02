import Link from 'next/link';
import type { DocStatus, Prisma } from '@prisma/client';
import { requirePage } from '@/server/session';
import { prisma } from '@/lib/db';
import { can } from '@/server/actor';
import { Card, PageHeader, FilterBar, Select, DocStatusBadge, Empty, Pagination } from '@/components/ui';
import { DOC_STATUS } from '@/lib/labels';
import { fmtDate } from '@/lib/format';

export default async function Transfers({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string }> }) {
  const actor = await requirePage('transfer.view');
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page || 1));
  const where: Prisma.AssetTransferWhereInput = {
    ...(sp.status ? { status: sp.status as DocStatus } : {}),
    ...(sp.q ? { OR: [{ docNo: { contains: sp.q, mode: 'insensitive' } }, { asset: { assetNo: { contains: sp.q, mode: 'insensitive' } } }, { asset: { name: { contains: sp.q, mode: 'insensitive' } } }] } : {}),
  };
  const [rows, total, depts, locs] = await Promise.all([
    prisma.assetTransfer.findMany({ where, include: { asset: true, requestedBy: true }, orderBy: { id: 'desc' }, take: 20, skip: (page - 1) * 20 }),
    prisma.assetTransfer.count({ where }),
    prisma.department.findMany(), prisma.location.findMany(),
  ]);
  const d = (id: number) => depts.find((x) => x.id === id)?.name;
  const l = (id: number) => locs.find((x) => x.id === id)?.name;
  return (
    <>
      <PageHeader title="โอนย้ายสินทรัพย์" actions={can(actor, 'transfer.create') && <Link className="btn-primary" href="/transfers/new">+ สร้างคำขอโอนย้าย</Link>} />
      <FilterBar action="/transfers">
        <div className="lg:col-span-2"><label className="label">ค้นหา</label><input name="q" className="input" defaultValue={sp.q} placeholder="เลขที่เอกสาร / สินทรัพย์" /></div>
        <Select name="status" label="สถานะ" defaultValue={sp.status} options={Object.entries(DOC_STATUS).map(([id, v]) => ({ id, label: v.label }))} />
      </FilterBar>
      <Card bodyClass="overflow-x-auto">
        {rows.length === 0 ? <Empty /> : (
          <table className="table">
            <thead><tr><th>เลขที่</th><th>วันที่ขอ</th><th>สินทรัพย์</th><th>แผนก (ต้นทาง → ปลายทาง)</th><th>ที่ตั้ง (ต้นทาง → ปลายทาง)</th><th>ผู้ร้องขอ</th><th>สถานะ</th></tr></thead>
            <tbody>{rows.map((t) => (
              <tr key={t.id}>
                <td><Link className="link" href={`/transfers/${t.id}`}>{t.docNo}</Link></td><td className="whitespace-nowrap">{fmtDate(t.requestDate)}</td>
                <td>{t.asset.assetNo} <span className="text-slate-500">{t.asset.name}</span></td>
                <td>{d(t.fromDepartmentId)} → <b>{d(t.toDepartmentId)}</b></td><td>{l(t.fromLocationId)} → <b>{l(t.toLocationId)}</b></td>
                <td>{t.requestedBy.fullName}</td><td><DocStatusBadge s={t.status} /></td>
              </tr>))}</tbody>
          </table>
        )}
        <Pagination page={page} pageSize={20} total={total} params={sp} />
      </Card>
    </>
  );
}
