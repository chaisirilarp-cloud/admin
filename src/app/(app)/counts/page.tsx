import Link from 'next/link';
import { requirePage } from '@/server/session';
import { prisma } from '@/lib/db';
import { can } from '@/server/actor';
import { Card, PageHeader, Badge, Empty } from '@/components/ui';
import { COUNT_STATUS } from '@/lib/labels';
import { fmtDate } from '@/lib/format';

export default async function Counts() {
  const actor = await requirePage('count.view');
  const rows = await prisma.physicalCountHeader.findMany({ include: { location: true, createdBy: true, _count: { select: { details: true } } }, orderBy: { id: 'desc' }, take: 100 });
  const stats = await prisma.physicalCountDetail.groupBy({ by: ['headerId', 'result'], _count: { _all: true }, where: { headerId: { in: rows.map((r) => r.id) } } });
  const st = (id: number, r: string) => stats.find((s) => s.headerId === id && s.result === r)?._count._all ?? 0;
  return (
    <>
      <PageHeader title="การนับสินทรัพย์และกระทบยอด" actions={can(actor, 'count.manage') && <Link className="btn-primary" href="/counts/new">+ เปิดรอบการนับ</Link>} />
      <Card bodyClass="overflow-x-auto">
        {rows.length === 0 ? <Empty>ยังไม่มีรอบการนับ</Empty> : (
          <table className="table">
            <thead><tr><th>เลขที่</th><th>รอบการนับ</th><th>ปี</th><th>ที่ตั้ง</th><th>วันที่นับ</th><th className="num">รายการ</th><th className="num">พบ</th><th className="num">ไม่พบ</th><th className="num">ยังไม่นับ</th><th>สถานะ</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id}>
                <td><Link className="link" href={`/counts/${r.id}`}>{r.docNo}</Link></td><td>{r.roundName}</td><td>{r.fiscalYear}</td><td>{r.location.name}</td><td>{fmtDate(r.countDate)}</td>
                <td className="num">{r._count.details}</td><td className="num text-emerald-700">{st(r.id, 'FOUND') + st(r.id, 'FOUND_DAMAGED') + st(r.id, 'WRONG_LOCATION')}</td>
                <td className="num text-rose-700">{st(r.id, 'NOT_FOUND')}</td><td className="num">{st(r.id, 'PENDING')}</td>
                <td><Badge className={COUNT_STATUS[r.status].color}>{COUNT_STATUS[r.status].label}</Badge></td>
              </tr>))}</tbody>
          </table>
        )}
      </Card>
    </>
  );
}
