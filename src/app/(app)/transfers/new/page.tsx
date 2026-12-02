import { requirePage } from '@/server/session';
import { prisma } from '@/lib/db';
import { lookups } from '@/server/services/master';
import { PageHeader, Card, KeyVal, AssetStatusBadge } from '@/components/ui';
import { AssetPicker } from '@/components/AssetPicker';
import { TransferForm } from '@/components/TransferForm';

export default async function NewTransfer({ searchParams }: { searchParams: Promise<{ assetId?: string; q?: string }> }) {
  await requirePage('transfer.create');
  const sp = await searchParams;
  const asset = sp.assetId ? await prisma.asset.findUnique({ where: { id: Number(sp.assetId) }, include: { department: true, costCenter: true, location: true, custodian: true } }) : null;
  const lk = await lookups();
  const ok = asset && ['ACTIVE', 'UNDER_REPAIR'].includes(asset.status);
  return (
    <>
      <PageHeader title="สร้างคำขอโอนย้ายสินทรัพย์" />
      <div className="space-y-4">
        {!asset ? <AssetPicker q={sp.q} statuses={['ACTIVE', 'UNDER_REPAIR']} basePath="/transfers/new" /> : (
          <Card title="1. สินทรัพย์ที่โอนย้าย (ต้นทาง)" actions={<a className="link text-sm" href="/transfers/new">เปลี่ยน</a>}>
            <KeyVal cols={3} items={[['สินทรัพย์', `${asset.assetNo} ${asset.name}`], ['สถานะ', <AssetStatusBadge key="s" s={asset.status} />], ['แผนก', asset.department.name],
              ['ศูนย์ต้นทุน', asset.costCenter.name], ['ที่ตั้ง', asset.location.name], ['ผู้ดูแล', asset.custodian?.fullName ?? '-']]} />
            {!ok && <p className="mt-3 text-sm text-rose-600">สินทรัพย์สถานะนี้ไม่สามารถโอนย้ายได้</p>}
          </Card>
        )}
        {asset && ok && <TransferForm assetId={asset.id} departments={lk.departments} costCenters={lk.costCenters} locations={lk.locations} users={lk.users} />}
      </div>
    </>
  );
}
