import { notFound, redirect } from 'next/navigation';
import { requirePage } from '@/server/session';
import { lookups } from '@/server/services/master';
import { prisma } from '@/lib/db';
import { PageHeader } from '@/components/ui';
import { AssetForm } from '@/components/AssetForm';
import { updateAssetAction } from '@/actions/assets';
import { can } from '@/server/actor';

export default async function EditAssetPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePage('asset.view');
  const a = await prisma.asset.findUnique({ where: { id: Number((await params).id) } });
  if (!a) notFound();
  const draft = a.status === 'DRAFT' || a.status === 'REJECTED';
  if (!(can(actor, 'asset.edit') || (draft && a.createdById === actor.id))) redirect('/forbidden');
  const lk = await lookups();
  return (
    <>
      <PageHeader title={`แก้ไขสินทรัพย์ ${a.assetNo}`} subtitle={a.name} />
      <AssetForm action={updateAssetAction} lk={lk} lockOrg={!draft} lockFinance={!draft}
        initial={{ ...a, cost: a.cost.toString(), salvageValue: a.salvageValue.toString() }} />
    </>
  );
}
