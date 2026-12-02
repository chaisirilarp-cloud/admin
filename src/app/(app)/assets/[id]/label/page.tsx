import { notFound } from 'next/navigation';
import { requirePage } from '@/server/session';
import { prisma } from '@/lib/db';
import { PrintButton } from '@/components/PrintButton';

/** ป้ายสินทรัพย์ (Code128 อย่างง่ายด้วยฟอนต์ไม่ได้ — ใช้รหัสข้อความขนาดใหญ่ให้เครื่องสแกน/พิมพ์ได้) */
export default async function LabelPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePage('asset.view');
  const a = await prisma.asset.findUnique({ where: { id: Number((await params).id) }, include: { location: true, department: true, company: true } });
  if (!a) notFound();
  return (
    <div className="mx-auto max-w-md">
      <div className="no-print mb-4 flex justify-end"><PrintButton /></div>
      <div className="rounded-lg border-2 border-slate-900 bg-white p-4">
        <div className="text-xs font-semibold uppercase">{a.company.name}</div>
        <div className="mt-2 font-mono text-3xl font-bold tracking-wider">{a.assetNo}</div>
        <div className="mt-1 font-mono text-sm">*{a.assetNo}*</div>
        <div className="mt-2 text-sm">{a.name}</div>
        <div className="mt-1 text-xs text-slate-600">{a.department.name} · {a.location.name}{a.inventoryNo ? ` · ${a.inventoryNo}` : ''}</div>
      </div>
    </div>
  );
}
