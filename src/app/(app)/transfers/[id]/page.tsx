import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requirePage } from '@/server/session';
import { getTransfer } from '@/server/services/transfers';
import { Card, PageHeader, KeyVal, DocStatusBadge } from '@/components/ui';
import { ApprovalPanel } from '@/components/ApprovalPanel';
import { Attachments } from '@/components/Attachments';
import { fmtDate, fmtDateTime } from '@/lib/format';

export default async function TransferDetail({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePage('transfer.view');
  const t = await getTransfer(Number((await params).id));
  if (!t) notFound();
  return (
    <>
      <PageHeader title={`ใบโอนย้าย ${t.docNo}`} subtitle={<span className="inline-flex items-center gap-2"><DocStatusBadge s={t.status} /> ขอเมื่อ {fmtDateTime(t.requestDate)} โดย {t.requestedBy.fullName}</span>} />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card title="สินทรัพย์">
            <KeyVal items={[['เลขที่สินทรัพย์', <Link key="a" className="link" href={`/assets/${t.assetId}`}>{t.asset.assetNo}</Link>], ['ชื่อ', t.asset.name], ['วันที่มีผล', fmtDate(t.effectiveDate)]]} />
          </Card>
          <Card title="รายละเอียดการโอนย้าย" bodyClass="overflow-x-auto">
            <table className="table">
              <thead><tr><th></th><th>ต้นทาง</th><th>ปลายทาง</th></tr></thead>
              <tbody>
                {(['department', 'costCenter', 'location', 'custodian'] as const).map((k) => (
                  <tr key={k}><td className="font-medium">{{ department: 'แผนก', costCenter: 'ศูนย์ต้นทุน', location: 'ที่ตั้ง', custodian: 'ผู้ดูแล' }[k]}</td>
                    <td>{t.from[k]}</td><td className={t.from[k] !== t.to[k] ? 'font-semibold text-brand-700' : ''}>{t.to[k]}</td></tr>
                ))}
              </tbody>
            </table>
            <div className="px-3 pb-3 pt-2 text-sm"><span className="text-slate-500">เหตุผล:</span> {t.reason}</div>
          </Card>
        </div>
        <div className="space-y-4">
          <ApprovalPanel returnTo={`/transfers/${t.id}`} actor={actor} docType="ASSET_TRANSFER" docId={t.id} amount={Number(t.asset.cost)} currentStep={t.currentStep} isPending={t.status === 'PENDING'} cancellable
            ctx={{ requesterId: t.requestedById, assetDepartmentId: t.fromDepartmentId, destDepartmentId: t.toDepartmentId }} />
          <Attachments actor={actor} entityType="TRANSFER" entityId={t.id} readOnly={t.status !== 'PENDING'} />
        </div>
      </div>
    </>
  );
}
