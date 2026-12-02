import { requirePage } from '@/server/session';
import { prisma } from '@/lib/db';
import { PageHeader, Card, KeyVal, AssetStatusBadge } from '@/components/ui';
import { AssetPicker } from '@/components/AssetPicker';
import { DisposalForm } from '@/components/DisposalForm';
import { fmtDate, fmtMoney } from '@/lib/format';

export default async function NewDisposal({ searchParams }: { searchParams: Promise<{ assetId?: string; q?: string }> }) {
  await requirePage('disposal.create');
  const sp = await searchParams;
  const a = sp.assetId ? await prisma.asset.findUnique({ where: { id: Number(sp.assetId) }, include: { department: true, location: true, depMethod: true } }) : null;
  const ok = a && ['ACTIVE', 'UNDER_REPAIR', 'LOST'].includes(a.status);
  return (
    <>
      <PageHeader title="ขอจำหน่าย / ตัดบัญชีสินทรัพย์" />
      <div className="space-y-4">
        {!a ? <AssetPicker q={sp.q} statuses={['ACTIVE', 'UNDER_REPAIR', 'LOST']} basePath="/disposals/new" /> : (
          <Card title="1. สินทรัพย์" actions={<a className="link text-sm" href="/disposals/new">เปลี่ยน</a>}>
            <KeyVal items={[['สินทรัพย์', `${a.assetNo} ${a.name}`], ['สถานะ', <AssetStatusBadge key="s" s={a.status} />], ['แผนก / ที่ตั้ง', `${a.department.name} / ${a.location.name}`],
              ['วันที่ได้มา', fmtDate(a.acquisitionDate)], ['ราคาทุน', fmtMoney(a.cost)], ['วิธีคิดค่าเสื่อม', a.depMethod.name]]} />
            {!ok && <p className="mt-3 text-sm text-rose-600">สินทรัพย์สถานะนี้ขอจำหน่ายไม่ได้</p>}
          </Card>
        )}
        {a && ok && <DisposalForm asset={{ id: a.id, cost: Number(a.cost), salvageValue: Number(a.salvageValue), usefulLifeMonths: a.usefulLifeMonths, acquisitionDate: a.acquisitionDate.toISOString(), methodCode: a.depMethod.code }} />}
      </div>
    </>
  );
}
