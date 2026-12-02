import Link from 'next/link';
import type { DocStatus, DisposalType, Prisma } from '@prisma/client';
import { requirePage } from '@/server/session';
import { prisma } from '@/lib/db';
import { can } from '@/server/actor';
import { Card, PageHeader, FilterBar, Select, DocStatusBadge, Empty, Pagination } from '@/components/ui';
import { DOC_STATUS, DISPOSAL_TYPE } from '@/lib/labels';
import { fmtDate, fmtMoney } from '@/lib/format';

export default async function Disposals({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; type?: string; page?: string }> }) {
  const actor = await requirePage('disposal.view');
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page || 1));
  const where: Prisma.AssetDisposalWhereInput = {
    ...(sp.status ? { status: sp.status as DocStatus } : {}),
    ...(sp.type ? { disposalType: sp.type as DisposalType } : {}),
    ...(sp.q ? { OR: [{ docNo: { contains: sp.q, mode: 'insensitive' } }, { asset: { assetNo: { contains: sp.q, mode: 'insensitive' } } }, { asset: { name: { contains: sp.q, mode: 'insensitive' } } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.assetDisposal.findMany({ where, include: { asset: true, requestedBy: true }, orderBy: { id: 'desc' }, take: 20, skip: (page - 1) * 20 }),
    prisma.assetDisposal.count({ where }),
  ]);
  return (
    <>
      <PageHeader title="จำหน่าย / ตัดบัญชีสินทรัพย์" actions={can(actor, 'disposal.create') && <Link className="btn-primary" href="/disposals/new">+ สร้างคำขอ</Link>} />
      <FilterBar action="/disposals">
        <div className="lg:col-span-2"><label className="label">ค้นหา</label><input name="q" className="input" defaultValue={sp.q} placeholder="เลขที่เอกสาร / สินทรัพย์" /></div>
        <Select name="type" label="ประเภท" defaultValue={sp.type} options={Object.entries(DISPOSAL_TYPE).map(([id, label]) => ({ id, label }))} />
        <Select name="status" label="สถานะ" defaultValue={sp.status} options={Object.entries(DOC_STATUS).map(([id, v]) => ({ id, label: v.label }))} />
      </FilterBar>
      <Card bodyClass="overflow-x-auto">
        {rows.length === 0 ? <Empty /> : (
          <table className="table">
            <thead><tr><th>เลขที่</th><th>วันที่จำหน่าย</th><th>ประเภท</th><th>สินทรัพย์</th><th className="num">มูลค่าตามบัญชี</th><th className="num">ราคาขาย</th><th className="num">กำไร(ขาดทุน)</th><th>ผู้ร้องขอ</th><th>สถานะ</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id}>
                <td><Link className="link" href={`/disposals/${r.id}`}>{r.docNo}</Link></td><td className="whitespace-nowrap">{fmtDate(r.disposalDate)}</td><td>{DISPOSAL_TYPE[r.disposalType]}</td>
                <td>{r.asset.assetNo} <span className="text-slate-500">{r.asset.name}</span></td>
                <td className="num">{fmtMoney(r.bookValue)}</td><td className="num">{fmtMoney(r.saleAmount)}</td>
                <td className={`num ${Number(r.gainLoss) < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>{fmtMoney(r.gainLoss)}</td>
                <td>{r.requestedBy.fullName}</td><td><DocStatusBadge s={r.status} /></td>
              </tr>))}</tbody>
          </table>
        )}
        <Pagination page={page} pageSize={20} total={total} params={sp} />
      </Card>
    </>
  );
}
