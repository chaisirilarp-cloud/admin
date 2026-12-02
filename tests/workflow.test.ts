/**
 * Integration tests ตามเกณฑ์ตรวจสอบของ Phase 1
 * รันกับฐานข้อมูลทดสอบ: npm run test:db  (สร้าง/รีเซ็ต fams_test ให้อัตโนมัติ)
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { actor, ref, prisma } from './helpers';
import { createAsset, updateAsset, changeAssetStatus } from '../src/server/services/assets';
import { createTransfer } from '../src/server/services/transfers';
import { createDisposal } from '../src/server/services/disposals';
import { act, myInbox } from '../src/server/services/approvals';
import { createCount, scanAsset, reconcile, closeCount } from '../src/server/services/counts';
import { calcDepreciation } from '../src/lib/depreciation';
import { assetRegister } from '../src/server/services/reports';

let R: Awaited<ReturnType<typeof ref>>;
before(async () => { R = await ref(); });
after(async () => { await prisma.$disconnect(); });

const auditCount = (entityType: string, entityId: number) => prisma.auditLog.count({ where: { entityType, entityId: String(entityId) } });

async function newAsset(name: string, extra: Record<string, unknown> = {}) {
  const u = await actor('user.it');
  return createAsset(u, {
    name, classId: R.com.id, companyId: R.company.id, departmentId: R.IT.id, costCenterId: R.CC_IT.id, locationId: R.L5.id,
    acquisitionDate: '2025-01-15', cost: 36000, salvageValue: 0, usefulLifeMonths: 36, depMethodId: R.sl.id, ...extra,
  });
}
async function approveCreate(id: number) {
  await act(await actor('asset1'), 'ASSET_CREATE', id, 'APPROVE');
  await act(await actor('finmgr'), 'ASSET_CREATE', id, 'APPROVE');
}

test('1. ลงทะเบียนสินทรัพย์: สร้าง → อนุมัติตามลำดับ ทีมสินทรัพย์ → ผจก.การเงิน → ACTIVE', async () => {
  const a = await newAsset('Test Notebook A', { serialNo: 'T-SN-001', inventoryNo: 'T-INV-001' });
  assert.equal(a.status, 'DRAFT');
  assert.match(a.assetNo, /^COM-2025-\d{5}$/);

  // ข้ามขั้น: ผจก.การเงินอนุมัติก่อนไม่ได้
  await assert.rejects(act(await actor('finmgr'), 'ASSET_CREATE', a.id, 'APPROVE'), /ทีมสินทรัพย์/);
  // ผู้ร้องขออนุมัติเองไม่ได้
  await assert.rejects(act(await actor('user.it'), 'ASSET_CREATE', a.id, 'APPROVE'));

  // inbox ของ asset1 ต้องเห็นเอกสาร
  assert.ok((await myInbox(await actor('asset1'))).some((i) => i.docId === a.id && i.docType === 'ASSET_CREATE'));
  await act(await actor('asset1'), 'ASSET_CREATE', a.id, 'APPROVE');
  let x = await prisma.asset.findUniqueOrThrow({ where: { id: a.id } });
  assert.equal(x.status, 'DRAFT');
  assert.equal(x.createStep, 2);
  await act(await actor('finmgr'), 'ASSET_CREATE', a.id, 'APPROVE');
  x = await prisma.asset.findUniqueOrThrow({ where: { id: a.id } });
  assert.equal(x.status, 'ACTIVE');

  const hist = await prisma.approvalHistory.findMany({ where: { docType: 'ASSET_CREATE', docId: a.id }, orderBy: { id: 'asc' } });
  assert.deepEqual(hist.map((h) => [h.stepNo, h.action]), [[0, 'SUBMIT'], [1, 'APPROVE'], [2, 'APPROVE']]);
  assert.equal(await prisma.assetMovement.count({ where: { assetId: a.id, movementType: 'CREATE' } }), 1);
  assert.equal(await auditCount('Asset', a.id), 3); // CREATE, APPROVE_STEP, APPROVE_FINAL

  // อนุมัติซ้ำไม่ได้
  await assert.rejects(act(await actor('finmgr'), 'ASSET_CREATE', a.id, 'APPROVE'), /ไม่อยู่ในสถานะรออนุมัติ/);
});

test('2. ป้องกันข้อมูลซ้ำ: หมายเลขครุภัณฑ์/ซีเรียลซ้ำไม่ได้', async () => {
  await assert.rejects(newAsset('Dup', { inventoryNo: 'T-INV-001' }), /หมายเลขครุภัณฑ์/);
  await assert.rejects(newAsset('Dup', { serialNo: 'T-SN-001' }), /ซีเรียล/);
  await assert.rejects(newAsset('Bad salvage', { salvageValue: 999999 }), /ซาก/);
});

test('3. ไม่อนุมัติการสร้าง → สถานะ REJECTED, ต้องระบุเหตุผล', async () => {
  const a = await newAsset('To be rejected');
  await assert.rejects(act(await actor('asset1'), 'ASSET_CREATE', a.id, 'REJECT'), /เหตุผล/);
  await act(await actor('asset1'), 'ASSET_CREATE', a.id, 'REJECT', 'ข้อมูลไม่ครบ');
  assert.equal((await prisma.asset.findUniqueOrThrow({ where: { id: a.id } })).status, 'REJECTED');
});

test('4. โอนย้าย: แผนกที่รับ → ทีมสินทรัพย์ แล้วอัปเดตแผนก/ที่ตั้ง/ศูนย์ต้นทุนถูกต้อง', async () => {
  const a = await newAsset('Transfer me');
  await approveCreate(a.id);
  const t = await createTransfer(await actor('user.it'), {
    assetId: a.id, toDepartmentId: R.HR.id, toCostCenterId: R.CC_HR.id, toLocationId: R.L6.id, effectiveDate: '2026-01-01', reason: 'ย้ายไปใช้งานที่ HR',
  });
  assert.equal((await prisma.asset.findUniqueOrThrow({ where: { id: a.id } })).status, 'IN_TRANSFER');
  // ทำรายการซ้อนไม่ได้ขณะอยู่ระหว่างโอน
  await assert.rejects(createDisposal(await actor('user.it'), { assetId: a.id, disposalType: 'WRITE_OFF', disposalDate: '2026-01-01', reason: 'xxx' }));
  // ผจก. IT (ไม่ใช่แผนกปลายทาง) อนุมัติไม่ได้
  await assert.rejects(act(await actor('mgr.it'), 'ASSET_TRANSFER', t.id, 'APPROVE'));
  await act(await actor('mgr.hr'), 'ASSET_TRANSFER', t.id, 'APPROVE');
  assert.equal((await prisma.asset.findUniqueOrThrow({ where: { id: a.id } })).departmentId, R.IT.id, 'ยังไม่เปลี่ยนจนกว่าจะอนุมัติครบ');
  await act(await actor('asset1'), 'ASSET_TRANSFER', t.id, 'APPROVE');
  const x = await prisma.asset.findUniqueOrThrow({ where: { id: a.id } });
  assert.equal(x.status, 'ACTIVE');
  assert.equal(x.departmentId, R.HR.id);
  assert.equal(x.locationId, R.L6.id);
  assert.equal(x.costCenterId, R.CC_HR.id);
  const mv = await prisma.assetMovement.findFirstOrThrow({ where: { assetId: a.id, movementType: 'TRANSFER' } });
  assert.equal(mv.fromDepartmentId, R.IT.id);
  assert.equal(mv.toDepartmentId, R.HR.id);
});

test('5. ศูนย์ต้นทุนต้องสังกัดแผนกปลายทาง', async () => {
  const a = await newAsset('CC mismatch');
  await approveCreate(a.id);
  await assert.rejects(
    createTransfer(await actor('user.it'), { assetId: a.id, toDepartmentId: R.HR.id, toCostCenterId: R.CC_IT.id, toLocationId: R.L6.id, effectiveDate: '2026-01-01', reason: 'test' }),
    /ไม่ได้สังกัด/,
  );
});

test('6. ปฏิเสธการโอน → คืนสถานะเดิม และยกเลิกโดยผู้ร้องขอได้', async () => {
  const a = await newAsset('Reject transfer');
  await approveCreate(a.id);
  const t = await createTransfer(await actor('user.it'), { assetId: a.id, toDepartmentId: R.HR.id, toCostCenterId: R.CC_HR.id, toLocationId: R.L6.id, effectiveDate: '2026-01-01', reason: 'test' });
  await act(await actor('mgr.hr'), 'ASSET_TRANSFER', t.id, 'REJECT', 'ไม่มีพื้นที่');
  let x = await prisma.asset.findUniqueOrThrow({ where: { id: a.id } });
  assert.equal(x.status, 'ACTIVE');
  assert.equal(x.departmentId, R.IT.id);
  const t2 = await createTransfer(await actor('user.it'), { assetId: a.id, toDepartmentId: R.HR.id, toCostCenterId: R.CC_HR.id, toLocationId: R.L6.id, effectiveDate: '2026-01-01', reason: 'test2' });
  await assert.rejects(act(await actor('asset1'), 'ASSET_TRANSFER', t2.id, 'CANCEL'), /ผู้ร้องขอ/);
  await act(await actor('user.it'), 'ASSET_TRANSFER', t2.id, 'CANCEL');
  x = await prisma.asset.findUniqueOrThrow({ where: { id: a.id } });
  assert.equal(x.status, 'ACTIVE');
});

test('7. จำหน่าย: ทีมสินทรัพย์ → ผจก. → CFO → CEO, คำนวณกำไร/ขาดทุนถูกต้อง', async () => {
  const a = await newAsset('Sell me');
  await approveCreate(a.id);
  const d = await createDisposal(await actor('user.it'), { assetId: a.id, disposalType: 'SALE', disposalDate: '2026-01-31', saleAmount: 20000, buyer: 'ร้านรับซื้อ', reason: 'ตกรุ่น' });
  // SL 36000/36 = 1000/เดือน, ม.ค.2025 – ม.ค.2026 = 13 เดือน → accum 13000, NBV 23000, ขาดทุน 3000
  assert.equal(Number(d.accumDep), 13000);
  assert.equal(Number(d.bookValue), 23000);
  assert.equal(Number(d.gainLoss), -3000);
  assert.equal((await prisma.asset.findUniqueOrThrow({ where: { id: a.id } })).status, 'PENDING_DISPOSAL');

  const order = ['asset1', 'mgr.it', 'cfo', 'ceo'];
  await assert.rejects(act(await actor('cfo'), 'ASSET_DISPOSAL', d.id, 'APPROVE'));
  await assert.rejects(act(await actor('mgr.hr'), 'ASSET_DISPOSAL', d.id, 'APPROVE')); // ผิดแผนก
  for (const [i, u] of order.entries()) {
    await act(await actor(u), 'ASSET_DISPOSAL', d.id, 'APPROVE');
    const s = (await prisma.asset.findUniqueOrThrow({ where: { id: a.id } })).status;
    assert.equal(s, i < order.length - 1 ? 'PENDING_DISPOSAL' : 'DISPOSED');
  }
  const h = await prisma.approvalHistory.findMany({ where: { docType: 'ASSET_DISPOSAL', docId: d.id }, orderBy: { id: 'asc' } });
  assert.deepEqual(h.map((x) => x.stepNo), [0, 1, 2, 3, 4]);
  // จำหน่ายแล้วแก้ไข/โอนไม่ได้
  await assert.rejects(createTransfer(await actor('user.it'), { assetId: a.id, toDepartmentId: R.HR.id, toCostCenterId: R.CC_HR.id, toLocationId: R.L6.id, effectiveDate: '2026-02-01', reason: 'xx' }));
});

test('8. ตัดบัญชี → WRITTEN_OFF, ราคาขาย = 0', async () => {
  const a = await newAsset('Write me off');
  await approveCreate(a.id);
  const d = await createDisposal(await actor('user.it'), { assetId: a.id, disposalType: 'WRITE_OFF', disposalDate: '2026-01-31', saleAmount: 5000, reason: 'ชำรุดซ่อมไม่ได้' });
  assert.equal(Number(d.saleAmount), 0);
  for (const u of ['asset1', 'mgr.it', 'cfo', 'ceo']) await act(await actor(u), 'ASSET_DISPOSAL', d.id, 'APPROVE');
  assert.equal((await prisma.asset.findUniqueOrThrow({ where: { id: a.id } })).status, 'WRITTEN_OFF');
  assert.equal(await prisma.assetMovement.count({ where: { assetId: a.id, movementType: 'WRITE_OFF' } }), 1);
});

test('9. แก้ไข: optimistic lock และห้ามเปลี่ยนแผนกโดยไม่ผ่านโอนย้าย', async () => {
  const a = await newAsset('Edit me');
  await approveCreate(a.id);
  const cur = await prisma.asset.findUniqueOrThrow({ where: { id: a.id } });
  const base = { name: 'Edited', classId: R.com.id, companyId: R.company.id, departmentId: R.IT.id, costCenterId: R.CC_IT.id, locationId: R.L5.id, acquisitionDate: '2025-01-15', cost: 36000, salvageValue: 0, usefulLifeMonths: 36, depMethodId: R.sl.id, brand: 'NewBrand' };
  const asset1 = await actor('asset1');
  await assert.rejects(updateAsset(asset1, a.id, { ...base, departmentId: R.HR.id, costCenterId: R.CC_HR.id }, cur.version), /โอนย้าย/);
  await assert.rejects(updateAsset(asset1, a.id, { ...base, cost: 1 }, cur.version), /บัญชี/);
  await updateAsset(asset1, a.id, base, cur.version);
  await assert.rejects(updateAsset(asset1, a.id, base, cur.version), /ผู้ใช้อื่น/); // version เก่า
  const log = await prisma.auditLog.findFirstOrThrow({ where: { entityType: 'Asset', entityId: String(a.id), action: 'UPDATE' } });
  assert.deepEqual(log.after, { name: 'Edited', brand: 'NewBrand' });
  // ผู้ใช้ทั่วไปไม่มีสิทธิ์แก้ไข
  await assert.rejects(updateAsset(await actor('user.it'), a.id, base, cur.version + 1), /สิทธิ์/);
});

test('10. เปลี่ยนสถานะ ซ่อมแซม/สูญหาย/ใช้งาน', async () => {
  const a = await newAsset('Repair me');
  await approveCreate(a.id);
  const u = await actor('asset1');
  await changeAssetStatus(u, a.id, 'UNDER_REPAIR', 'ส่งซ่อม');
  assert.equal((await prisma.asset.findUniqueOrThrow({ where: { id: a.id } })).status, 'UNDER_REPAIR');
  await assert.rejects(changeAssetStatus(u, a.id, 'DISPOSED', 'x'));
  await changeAssetStatus(u, a.id, 'ACTIVE', 'ซ่อมเสร็จ');
});

test('11. การนับและกระทบยอด', async () => {
  const mgr = await actor('asset1');
  const loc = await prisma.location.findUniqueOrThrow({ where: { code: 'HQ-SRV' } });
  const h = await createCount(mgr, { roundName: 'นับประจำปี', fiscalYear: 2026, locationId: loc.id, countDate: '2026-12-01' });
  const rec0 = await reconcile(h.id);
  const expected = rec0!.summary.bookCount;
  assert.ok(expected >= 2);
  await assert.rejects(createCount(mgr, { roundName: 'ซ้ำ', fiscalYear: 2026, locationId: loc.id, countDate: '2026-12-01' }), /ยังเปิดอยู่/);

  const details = rec0!.header.details;
  await scanAsset(mgr, h.id, { code: details[0].asset.assetNo });
  await scanAsset(mgr, h.id, { code: details[1].asset.inventoryNo!, result: 'FOUND_DAMAGED' });
  const other = await prisma.asset.findFirstOrThrow({ where: { status: 'ACTIVE', locationId: { not: loc.id } } });
  const wrong = await scanAsset(mgr, h.id, { code: other.assetNo });
  assert.equal(wrong.detail.result, 'WRONG_LOCATION');
  await assert.rejects(scanAsset(mgr, h.id, { code: 'NOPE-123' }), /ไม่พบ/);

  const rec = await reconcile(h.id);
  assert.equal(rec!.summary.found, 1);
  assert.equal(rec!.summary.damaged, 1);
  assert.equal(rec!.summary.wrongLocation, 1);
  assert.equal(rec!.summary.pending, expected - 2);

  await closeCount(mgr, h.id, { markNotFoundAsLost: true, relocateWrongLocation: true, markDamagedAsRepair: true });
  const rec2 = await reconcile(h.id);
  assert.equal(rec2!.header.status, 'CLOSED');
  assert.equal(rec2!.summary.pending, 0);
  assert.equal(rec2!.summary.notFound, expected - 2);
  assert.equal((await prisma.asset.findUniqueOrThrow({ where: { id: other.id } })).locationId, loc.id);
  assert.equal((await prisma.asset.findUniqueOrThrow({ where: { id: details[1].assetId } })).status, 'UNDER_REPAIR');
  if (expected > 2) assert.equal((await prisma.asset.findUniqueOrThrow({ where: { id: details[2].assetId } })).status, 'LOST');
  await assert.rejects(scanAsset(mgr, h.id, { code: details[0].asset.assetNo }), /ปิดแล้ว/);
});

test('12. ค่าเสื่อมราคา SL / DDB / NONE', () => {
  const base = { cost: 120000, salvageValue: 0, usefulLifeMonths: 60, acquisitionDate: new Date(2024, 0, 10) };
  const sl = calcDepreciation({ ...base, methodCode: 'SL' }, new Date(2024, 11, 31));
  assert.equal(sl.accumDep, 24000);
  assert.equal(sl.bookValue, 96000);
  const full = calcDepreciation({ ...base, methodCode: 'SL' }, new Date(2035, 0, 1));
  assert.equal(full.bookValue, 0);
  const ddb = calcDepreciation({ ...base, methodCode: 'DDB' }, new Date(2024, 11, 31));
  assert.ok(ddb.accumDep > sl.accumDep);
  const ddbFull = calcDepreciation({ ...base, salvageValue: 1000, methodCode: 'DDB' }, new Date(2035, 0, 1));
  assert.equal(ddbFull.bookValue, 1000);
  assert.equal(calcDepreciation({ ...base, methodCode: 'NONE' }).accumDep, 0);
});

test('13. รายงานทะเบียนรวมยอดตรงกับรายการ และ Audit log/Movement แก้ไขย้อนหลังไม่ได้', async () => {
  const r = await assetRegister({});
  const sum = r.rows.reduce((s, x) => s + Number(x.cost), 0);
  assert.equal(Math.round(sum * 100), Math.round(r.total.cost * 100));
  assert.ok(r.rows.every((x) => !['DISPOSED', 'WRITTEN_OFF', 'DRAFT', 'REJECTED'].includes(x.status)));
  await assert.rejects(prisma.auditLog.deleteMany({}), /append-only/);
  await assert.rejects(prisma.assetMovement.updateMany({ data: { remark: 'hack' } }), /append-only/);
  await assert.rejects(prisma.approvalHistory.deleteMany({}), /append-only/);
});

test('14. เลขที่เอกสารไม่ซ้ำเมื่อสร้างพร้อมกัน', async () => {
  const results = await Promise.all(Array.from({ length: 8 }, (_, i) => newAsset(`Concurrent ${i}`)));
  const nos = new Set(results.map((r) => r.assetNo));
  assert.equal(nos.size, 8);
});

test('15. โอนย้ายพร้อมกันสองคำขอ → สำเร็จเพียงคำขอเดียว', async () => {
  const a = await newAsset('Race');
  await approveCreate(a.id);
  const u = await actor('user.it');
  const mk = () => createTransfer(u, { assetId: a.id, toDepartmentId: R.HR.id, toCostCenterId: R.CC_HR.id, toLocationId: R.L6.id, effectiveDate: '2026-01-01', reason: 'race' });
  const res = await Promise.allSettled([mk(), mk(), mk()]);
  assert.equal(res.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(await prisma.assetTransfer.count({ where: { assetId: a.id, status: 'PENDING' } }), 1);
});
