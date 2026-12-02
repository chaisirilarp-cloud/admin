import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requirePage } from '@/server/session';
import { prisma } from '@/lib/db';
import { Card, PageHeader, KeyVal, DocStatusBadge } from '@/components/ui';
import { ApprovalPanel } from '@/components/ApprovalPanel';
import { Attachments } from '@/components/Attachments';
import { DISPOSAL_TYPE } from '@/lib/labels';
import { fmtDate, fmtDateTime, fmtMoney } from '@/lib/format';

export default async function DisposalDetail({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePage('disposal.view');
  const r = await prisma.assetDisposal.findUnique({ where: { id: Number((await params).id) }, include: { asset: { include: { department: true, location: true } }, requestedBy: true } });
  if (!r) notFound();
  const gl = Number(r.gainLoss);
  return (
    <>
      <PageHeader title={`ใบขอ${DISPOSAL_TYPE[r.disposalType]} ${r.docNo}`} subtitle={<span className="inline-flex items-center gap-2"><DocStatusBadge s={r.status} /> ขอเมื่อ {fmtDateTime(r.requestDate)} โดย {r.requestedBy.fullName}</span>} />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card title="สินทรัพย์">
            <KeyVal items={[['เลขที่สินทรัพย์', <Link key="a" className="link" href={`/assets/${r.assetId}`}>{r.asset.assetNo}</Link>], ['ชื่อ', r.asset.name], ['แผนก / ที่ตั้ง', `${r.asset.department.name} / ${r.asset.location.name}`]]} />
          </Card>
          <Card title="มูลค่าและผลการจำหน่าย">
            <KeyVal cols={3} items={[
              ['ประเภท', DISPOSAL_TYPE[r.disposalType]], ['วันที่จำหน่าย', fmtDate(r.disposalDate)], ['ผู้ซื้อ/ผู้รับ', r.buyer],
              ['ราคาทุน', fmtMoney(r.cost)], ['ค่าเสื่อมสะสม ณ วันจำหน่าย', fmtMoney(r.accumDep)], ['มูลค่าตามบัญชี', <b key="b">{fmtMoney(r.bookValue)}</b>],
              ['ราคาขาย', fmtMoney(r.saleAmount)], ['กำไร (ขาดทุน)', <b key="g" className={gl < 0 ? 'text-rose-600' : 'text-emerald-700'}>{fmtMoney(gl)}</b>], ['เหตุผล', r.reason],
            ]} />
          </Card>
        </div>
        <div className="space-y-4">
          <ApprovalPanel returnTo={`/disposals/${r.id}`} actor={actor} docType="ASSET_DISPOSAL" docId={r.id} amount={Number(r.cost)} currentStep={r.currentStep} isPending={r.status === 'PENDING'} cancellable
            ctx={{ requesterId: r.requestedById, assetDepartmentId: r.asset.departmentId }} />
          <Attachments actor={actor} entityType="DISPOSAL" entityId={r.id} readOnly={r.status !== 'PENDING'} />
        </div>
      </div>
    </>
  );
}
