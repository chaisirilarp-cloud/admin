import { NextResponse } from 'next/server';
import { getActor } from '@/server/session';
import { can } from '@/server/actor';
import { toCsv } from '@/lib/csv';
import { listAssets } from '@/server/services/assets';
import { assetRegister, summaryBy, disposalReport, transferReport } from '@/server/services/reports';
import { reconcile } from '@/server/services/counts';
import { prisma } from '@/lib/db';
import { ASSET_STATUS, COUNT_RESULT, DISPOSAL_TYPE } from '@/lib/labels';
import { toDateInput } from '@/lib/format';
import { writeAudit } from '@/server/audit';

const d = (x?: Date | null) => (x ? toDateInput(x) : '');
const n = (x: unknown) => Number(x ?? 0).toFixed(2);

export async function GET(req: Request, { params }: { params: Promise<{ type: string }> }) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const type = (await params).type;
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  let csv: string;

  if (type === 'assets') {
    if (!can(actor, 'asset.view')) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    const { rows } = await listAssets({ ...sp, page: '1', pageSize: 100000 });
    csv = toCsv(
      ['เลขที่สินทรัพย์', 'ชื่อ', 'ประเภท', 'หมวดหมู่', 'บริษัท', 'แผนก', 'ศูนย์ต้นทุน', 'ที่ตั้ง', 'ผู้ดูแล', 'วันที่ได้มา', 'ราคาทุน', 'มูลค่าซาก', 'อายุ(เดือน)', 'วิธีคิดค่าเสื่อม', 'ค่าเสื่อมสะสม', 'มูลค่าตามบัญชี', 'หมายเลขครุภัณฑ์', 'ซีเรียล', 'ยี่ห้อ', 'รุ่น', 'สถานะ'],
      rows.map((a) => [a.assetNo, a.name, a.assetClass.name, a.category?.name, a.company.name, a.department.name, a.costCenter.code, a.location.name, a.custodian?.fullName, d(a.acquisitionDate), n(a.cost), n(a.salvageValue), a.usefulLifeMonths, a.depMethod.code, n(a.dep.accumDep), n(a.dep.bookValue), a.inventoryNo, a.serialNo, a.brand, a.model, ASSET_STATUS[a.status].label]),
    );
  } else if (type === 'register' || type === 'depreciation') {
    if (!can(actor, 'report.view')) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    const r = await assetRegister(sp);
    csv = toCsv(['เลขที่สินทรัพย์', 'ชื่อ', 'ประเภท', 'แผนก', 'ศูนย์ต้นทุน', 'วันที่ได้มา', 'วิธี', 'อายุ(เดือน)', 'เดือนที่คิดแล้ว', 'ราคาทุน', 'ค่าเสื่อมต่อเดือน', 'ค่าเสื่อมสะสม', 'มูลค่าตามบัญชี'],
      r.rows.map((a) => [a.assetNo, a.name, a.assetClass.name, a.department.name, a.costCenter.code, d(a.acquisitionDate), a.depMethod.code, a.usefulLifeMonths, a.dep.monthsElapsed, n(a.cost), n(a.dep.monthlyDep), n(a.dep.accumDep), n(a.dep.bookValue)]));
  } else if (type === 'summary') {
    if (!can(actor, 'report.view')) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    const dim = (['department', 'assetClass', 'location', 'costCenter'].includes(sp.by) ? sp.by : 'department') as 'department';
    const rows = await summaryBy(dim, sp.asOf ? new Date(sp.asOf) : new Date());
    csv = toCsv(['กลุ่ม', 'จำนวน', 'ราคาทุน', 'ค่าเสื่อมสะสม', 'มูลค่าตามบัญชี', 'ค่าเสื่อมต่อเดือน'], rows.map((g) => [g.label, g.count, n(g.cost), n(g.accum), n(g.nbv), n(g.monthly)]));
  } else if (type === 'disposals') {
    if (!can(actor, 'report.view')) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    const r = await disposalReport(sp.from, sp.to);
    csv = toCsv(['เลขที่เอกสาร', 'วันที่จำหน่าย', 'ประเภท', 'เลขที่สินทรัพย์', 'ชื่อ', 'แผนก', 'ราคาทุน', 'ค่าเสื่อมสะสม', 'มูลค่าตามบัญชี', 'ราคาขาย', 'กำไร(ขาดทุน)', 'ผู้ซื้อ', 'เหตุผล'],
      r.rows.map((x) => [x.docNo, d(x.disposalDate), DISPOSAL_TYPE[x.disposalType], x.asset.assetNo, x.asset.name, x.asset.department.name, n(x.cost), n(x.accumDep), n(x.bookValue), n(x.saleAmount), n(x.gainLoss), x.buyer, x.reason]));
  } else if (type === 'transfers') {
    if (!can(actor, 'report.view')) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    const r = await transferReport(sp.from, sp.to);
    csv = toCsv(['วันที่', 'เลขที่เอกสาร', 'เลขที่สินทรัพย์', 'ชื่อ', 'แผนกต้นทาง', 'แผนกปลายทาง', 'ที่ตั้งต้นทาง', 'ที่ตั้งปลายทาง', 'เหตุผล'],
      r.rows.map((m) => [d(m.movementDate), m.refDocNo, m.asset.assetNo, m.asset.name, m.fromDept, m.toDept, m.fromLoc, m.toLoc, m.remark]));
  } else if (type === 'count') {
    if (!can(actor, 'count.view')) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    const r = await reconcile(Number(sp.id));
    if (!r) return NextResponse.json({ error: 'not found' }, { status: 404 });
    csv = toCsv(['เลขที่สินทรัพย์', 'ชื่อ', 'ที่ตั้งตามทะเบียน', 'อยู่ในรายการรอบนี้', 'ผลการนับ', 'สแกนเมื่อ', 'ผู้สแกน', 'ตำแหน่ง', 'หมายเหตุ', 'ราคาทุน'],
      r.header.details.map((x) => [x.asset.assetNo, x.asset.name, x.asset.location.name, x.expected ? 'ใช่' : 'ไม่ใช่', COUNT_RESULT[x.result].label, x.scannedAt?.toISOString(), x.scannedBy?.fullName, x.position, x.remark, n(x.asset.cost)]));
  } else {
    return NextResponse.json({ error: 'unknown report' }, { status: 404 });
  }

  await writeAudit(prisma, actor, { action: 'EXPORT', entityType: 'Report', entityId: type, summary: `ส่งออกรายงาน ${type}`, after: sp });
  return new NextResponse(csv, {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${type}-${toDateInput(new Date())}.csv"` },
  });
}
