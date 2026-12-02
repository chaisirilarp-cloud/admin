import type { AssetStatus, Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { assetListInclude, assetWhere, withNbv, type AssetFilter } from './assets';
import { ON_BOOK } from './counts';

const REGISTERED: AssetStatus[] = ['ACTIVE', 'IN_TRANSFER', 'PENDING_DISPOSAL', 'UNDER_REPAIR', 'LOST'];

export async function assetRegister(f: AssetFilter & { asOf?: string }) {
  const asOf = f.asOf ? new Date(f.asOf) : new Date();
  const where: Prisma.AssetWhereInput = { ...assetWhere(f), ...(f.status ? {} : { status: { in: REGISTERED } }) };
  const rows = await prisma.asset.findMany({ where, include: assetListInclude, orderBy: { assetNo: 'asc' } });
  const data = rows.map((r) => withNbv(r, asOf));
  const total = data.reduce((s, r) => ({ cost: s.cost + Number(r.cost), accum: s.accum + r.dep.accumDep, nbv: s.nbv + r.dep.bookValue }), { cost: 0, accum: 0, nbv: 0 });
  return { asOf, rows: data, total };
}

type Group = { key: string; label: string; count: number; cost: number; accum: number; nbv: number; monthly: number };

export async function summaryBy(dim: 'department' | 'assetClass' | 'location' | 'costCenter', asOf = new Date()) {
  const rows = await prisma.asset.findMany({ where: { status: { in: REGISTERED } }, include: assetListInclude });
  const map = new Map<string, Group>();
  for (const r of rows.map((x) => withNbv(x, asOf))) {
    const ref = r[dim] as { code: string; name: string };
    const g = map.get(ref.code) ?? { key: ref.code, label: `${ref.code} - ${ref.name}`, count: 0, cost: 0, accum: 0, nbv: 0, monthly: 0 };
    g.count++; g.cost += Number(r.cost); g.accum += r.dep.accumDep; g.nbv += r.dep.bookValue;
    g.monthly += r.dep.bookValue > Number(r.salvageValue) ? r.dep.monthlyDep : 0;
    map.set(ref.code, g);
  }
  return [...map.values()].sort((a, b) => b.cost - a.cost);
}

export async function disposalReport(from?: string, to?: string) {
  const where: Prisma.AssetDisposalWhereInput = { status: 'APPROVED' };
  if (from || to) where.disposalDate = { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lte: new Date(to) } : {}) };
  const rows = await prisma.assetDisposal.findMany({ where, include: { asset: { include: { department: true } }, requestedBy: true }, orderBy: { disposalDate: 'asc' } });
  const total = rows.reduce((s, r) => ({ cost: s.cost + Number(r.cost), nbv: s.nbv + Number(r.bookValue), sale: s.sale + Number(r.saleAmount), gl: s.gl + Number(r.gainLoss) }), { cost: 0, nbv: 0, sale: 0, gl: 0 });
  return { rows, total };
}

export async function transferReport(from?: string, to?: string) {
  const where: Prisma.AssetMovementWhereInput = { movementType: 'TRANSFER' };
  if (from || to) where.movementDate = { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lte: new Date(`${to}T23:59:59`) } : {}) };
  return movementsWithNames(where, 2000);
}

/** แปลงรหัสอ้างอิงในตาราง movement เป็นชื่อ */
export async function movementsWithNames(where: Prisma.AssetMovementWhereInput, take = 50, skip = 0) {
  const [rows, total] = await Promise.all([
    prisma.assetMovement.findMany({ where, include: { asset: { select: { id: true, assetNo: true, name: true } }, createdBy: { select: { fullName: true } } }, orderBy: { id: 'desc' }, take, skip }),
    prisma.assetMovement.count({ where }),
  ]);
  const ids = (k: 'Department' | 'Location') => [...new Set(rows.flatMap((r) => [r[`from${k}Id`], r[`to${k}Id`]]).filter((x): x is number => !!x))];
  const [depts, locs] = await Promise.all([
    prisma.department.findMany({ where: { id: { in: ids('Department') } } }),
    prisma.location.findMany({ where: { id: { in: ids('Location') } } }),
  ]);
  const dn = (id: number | null) => (id ? depts.find((d) => d.id === id)?.name ?? '-' : null);
  const ln = (id: number | null) => (id ? locs.find((d) => d.id === id)?.name ?? '-' : null);
  return { total, rows: rows.map((r) => ({ ...r, fromDept: dn(r.fromDepartmentId), toDept: dn(r.toDepartmentId), fromLoc: ln(r.fromLocationId), toLoc: ln(r.toLocationId) })) };
}

export async function dashboard() {
  const [byStatus, onBook, pendingCreate, pendingTrf, pendingDsp, openCounts, recent] = await Promise.all([
    prisma.asset.groupBy({ by: ['status'], _count: { _all: true }, _sum: { cost: true } }),
    prisma.asset.findMany({ where: { status: { in: ON_BOOK } }, include: assetListInclude }),
    prisma.asset.count({ where: { status: 'DRAFT', createStatus: 'PENDING' } }),
    prisma.assetTransfer.count({ where: { status: 'PENDING' } }),
    prisma.assetDisposal.count({ where: { status: 'PENDING' } }),
    prisma.physicalCountHeader.count({ where: { status: 'OPEN' } }),
    movementsWithNames({}, 8),
  ]);
  const enriched = onBook.map((a) => withNbv(a));
  const totalCost = enriched.reduce((s, a) => s + Number(a.cost), 0);
  const totalNbv = enriched.reduce((s, a) => s + a.dep.bookValue, 0);
  const group = (fn: (a: (typeof enriched)[number]) => string) => {
    const m = new Map<string, { label: string; count: number; cost: number; nbv: number }>();
    for (const a of enriched) {
      const k = fn(a);
      const g = m.get(k) ?? { label: k, count: 0, cost: 0, nbv: 0 };
      g.count++; g.cost += Number(a.cost); g.nbv += a.dep.bookValue;
      m.set(k, g);
    }
    return [...m.values()].sort((a, b) => b.cost - a.cost);
  };
  return {
    byStatus: byStatus.map((s) => ({ status: s.status, count: s._count._all, cost: Number(s._sum.cost ?? 0) })),
    onBookCount: enriched.length, totalCost, totalNbv,
    byClass: group((a) => a.assetClass.name),
    byDept: group((a) => a.department.name).slice(0, 8),
    pending: { create: pendingCreate, transfer: pendingTrf, disposal: pendingDsp },
    openCounts, recent: recent.rows,
  };
}
