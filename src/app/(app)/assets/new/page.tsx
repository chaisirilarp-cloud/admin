import { requirePage } from '@/server/session';
import { lookups } from '@/server/services/master';
import { PageHeader } from '@/components/ui';
import { AssetForm } from '@/components/AssetForm';
import { createAssetAction } from '@/actions/assets';

export default async function NewAssetPage() {
  await requirePage('asset.create');
  const lk = await lookups();
  return (
    <>
      <PageHeader title="บันทึกสินทรัพย์ใหม่" subtitle="ระบบจะออกเลขที่สินทรัพย์อัตโนมัติ และส่งขออนุมัติ: ทีมสินทรัพย์ → ผู้จัดการฝ่ายการเงิน" />
      <AssetForm action={createAssetAction} lk={lk} />
    </>
  );
}
