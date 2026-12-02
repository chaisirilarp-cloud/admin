import Link from 'next/link';
import type { AssetStatus } from '@prisma/client';
import { prisma } from '@/lib/db';
import { AssetStatusBadge } from './ui';

/** ค้นหาและเลือกสินทรัพย์ (GET form) สำหรับหน้าสร้างธุรกรรม */
export async function AssetPicker({ q, statuses, basePath }: { q?: string; statuses: AssetStatus[]; basePath: string }) {
  const rows = q
    ? await prisma.asset.findMany({
        where: { status: { in: statuses }, OR: [{ assetNo: { contains: q, mode: 'insensitive' } }, { name: { contains: q, mode: 'insensitive' } }, { inventoryNo: { contains: q, mode: 'insensitive' } }, { serialNo: { contains: q, mode: 'insensitive' } }] },
        include: { department: true, location: true }, take: 20, orderBy: { assetNo: 'asc' },
      })
    : [];
  return (
    <div className="card card-body">
      <h2 className="mb-3">1. เลือกสินทรัพย์</h2>
      <form method="get" className="flex gap-2">
        <input name="q" defaultValue={q} className="input" placeholder="ค้นหาด้วยเลขที่สินทรัพย์ ชื่อ หมายเลขครุภัณฑ์ หรือซีเรียล" autoFocus />
        <button className="btn-primary">ค้นหา</button>
      </form>
      {q && (
        <ul className="mt-3 divide-y divide-slate-100 text-sm">
          {rows.length === 0 && <li className="py-3 text-slate-500">ไม่พบสินทรัพย์ที่ทำรายการได้</li>}
          {rows.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 py-2">
              <span><b>{r.assetNo}</b> {r.name} <span className="text-slate-500">· {r.department.name} · {r.location.name}</span> <AssetStatusBadge s={r.status} /></span>
              <Link className="btn-secondary btn-sm" href={`${basePath}?assetId=${r.id}`}>เลือก</Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
