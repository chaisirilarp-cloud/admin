// E2E smoke test ผ่านหน้าเว็บจริง (Playwright)
// ใช้: BASE_URL=http://localhost:3000 node scripts/e2e-smoke.mjs [screenshotDir]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'); // ติดตั้ง: npm i -D playwright (หรือใช้ตัวที่มีในเครื่อง)
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const PW = process.env.E2E_PASSWORD || 'P@ssw0rd123';
const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const browser = await chromium.launch();
const errors = [];
const log = (m) => console.log(`✔ ${m}`);

async function session(user) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${user}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && !/favicon|fonts\.g/.test(m.text()) && errors.push(`${user}: ${m.text()}`));
  await page.goto(`${BASE}/login`);
  await page.fill('#username', user);
  await page.fill('#password', PW);
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith('/login')), page.click('button[type=submit]')]);
  return page;
}
const shot = async (page, name) => shots && page.screenshot({ path: path.join(shots, `${name}.png`), fullPage: true });
const opt = async (page, sel, textPart) => {
  const v = await page.$$eval(`${sel} option`, (os, t) => os.find((o) => o.textContent.includes(t))?.value, textPart);
  if (!v) throw new Error(`option ${textPart} not found in ${sel}`);
  await page.selectOption(sel, v);
};

// 1) ผู้ใช้ทั่วไปบันทึกสินทรัพย์ใหม่ พร้อมไฟล์แนบ
const tmp = path.join(shots || '.', 'invoice.txt');
writeFileSync(tmp, 'Invoice #E2E-001');
let p = await session('user.it');
await shot(p, '01-dashboard');
await p.goto(`${BASE}/assets/new`);
const name = `E2E Notebook ${Date.now()}`;
await p.fill('input[name=name]', name);
await opt(p, 'select[name=classId]', 'COM');
await opt(p, 'select[name=departmentId]', 'IT -');
await opt(p, 'select[name=costCenterId]', 'CC-IT');
await opt(p, 'select[name=locationId]', 'HQ-5F');
await p.fill('input[name=acquisitionDate]', '2025-06-01');
await p.fill('input[name=cost]', '48000');
await p.fill('input[name=serialNo]', `E2E-${Date.now()}`);
await p.setInputFiles('input[name=files]', tmp);
await shot(p, '02-asset-form');
await Promise.all([p.waitForURL(/\/assets\/\d+\?created=1/), p.click('button[type=submit]')]);
const assetUrl = p.url().split('?')[0];
const assetNo = (await p.textContent('h1')).split(' · ')[0];
if (!(await p.textContent('body')).includes('รออนุมัติสร้าง')) throw new Error('status should be DRAFT');
if (!(await p.textContent('body')).includes('invoice.txt')) throw new Error('attachment missing');
log(`สร้างสินทรัพย์ ${assetNo} (รออนุมัติ) + เอกสารแนบ`);
await shot(p, '03-asset-draft');

// 2) อนุมัติ: ทีมสินทรัพย์ → ผจก.การเงิน
for (const u of ['asset1', 'finmgr']) {
  const q = await session(u);
  await q.goto(`${BASE}/approvals`);
  if (!(await q.textContent('body')).includes(assetNo)) throw new Error(`${u} inbox missing ${assetNo}`);
  if (u === 'asset1') await shot(q, '04-inbox');
  await q.goto(assetUrl);
  await q.fill('textarea[name=comment]', `ok by ${u}`);
  await q.click('button[value=APPROVE]');
  await q.waitForSelector('text=✓ อนุมัติเรียบร้อย');
  log(`${u} อนุมัติ`);
  await q.context().close();
}
await p.goto(assetUrl);
if (!(await p.textContent('body')).includes('ใช้งาน')) throw new Error('asset not active');
log('สินทรัพย์เปลี่ยนเป็น “ใช้งาน”');

// 3) โอนย้าย IT → HR
await p.goto(`${BASE}${new URL(assetUrl).pathname.replace('/assets/', '/transfers/new?assetId=')}`);
await opt(p, 'select[name=toDepartmentId]', 'HR -');
await opt(p, 'select[name=toCostCenterId]', 'CC-HR');
await opt(p, 'select[name=toLocationId]', 'HQ-6F');
await p.fill('textarea[name=reason]', 'E2E ย้ายไปใช้งานที่ HR');
await Promise.all([p.waitForURL(/\/transfers\/\d+$/), p.click('button[type=submit]')]);
const trfUrl = p.url();
await shot(p, '05-transfer');
for (const u of ['mgr.hr', 'asset1']) {
  const q = await session(u);
  await q.goto(trfUrl);
  await q.click('button[value=APPROVE]');
  await q.waitForSelector('text=✓ อนุมัติเรียบร้อย');
  await q.context().close();
}
await p.goto(assetUrl);
const body = await p.textContent('body');
if (!body.includes('HR - ทรัพยากรบุคคล') || !body.includes('HQ-6F')) throw new Error('transfer not applied');
log('โอนย้ายแล้ว แผนก/ที่ตั้งอัปเดตเป็น HR / HQ-6F');
await shot(p, '06-asset-after-transfer');
await p.context().close();

// 4) หน้าอื่น ๆ โหลดได้ (admin)
const a = await session('admin');
for (const [url, n] of [['/assets', '07-assets'], ['/movements', '08-movements'], ['/reports', '09-reports'], ['/reports?tab=register', null], ['/audit', '10-audit'], ['/counts', null], ['/admin/users', null], ['/admin/roles', '11-roles'], ['/settings', null], ['/settings/master/location', null], ['/settings/approval', '12-matrix'], ['/disposals/new', null], ['/profile', null]]) {
  const r = await a.goto(`${BASE}${url}`);
  if (!r.ok()) throw new Error(`${url} -> ${r.status()}`);
  if (n) await shot(a, n);
}
log('ทุกหน้าโหลดได้');
const csv = await a.request.get(`${BASE}/api/export/assets`);
if (!(await csv.text()).includes(assetNo)) throw new Error('CSV missing asset');
log('ส่งออก CSV ได้');

// 5) การนับ
await a.context().close();
const c = await session('asset2');
await c.goto(`${BASE}/counts/new`);
await opt(c, 'select[name=locationId]', 'HQ-6F');
await Promise.all([c.waitForURL(/\/counts\/\d+$/), c.click('button[type=submit]')]).catch(async (e) => {
  const err = await c.textContent('[role=alert]').catch(() => '');
  throw new Error(`count create failed: ${err || e.message}`);
});
await c.fill('input[name=code]', assetNo);
await c.press('input[name=code]', 'Enter');
await c.waitForSelector(`text=✓ ${assetNo}`);
await c.reload();
await shot(c, '13-count');
log('สแกนนับสินทรัพย์ได้');
await c.context().close();

// 6) ผู้ใช้ทั่วไปเข้าหน้าผู้ดูแลไม่ได้
const u2 = await session('user.hr');
await u2.goto(`${BASE}/admin/users`);
if (!u2.url().includes('/forbidden')) throw new Error('RBAC not enforced');
log('ป้องกันสิทธิ์หน้าผู้ดูแลระบบ');

await browser.close();
if (errors.length) { console.error('Browser errors:\n' + errors.join('\n')); process.exit(1); }
console.log('E2E smoke: ALL PASSED');
