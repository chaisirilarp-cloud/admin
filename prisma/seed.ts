/* eslint-disable no-console */
import { PrismaClient, Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { PERMISSIONS, ALL_PERMISSIONS, type PermissionCode } from '../src/lib/permissions';

const prisma = new PrismaClient();
const DEFAULT_PASSWORD = 'P@ssw0rd123';

const ROLES: { code: string; name: string; description: string; perms: PermissionCode[] | 'ALL' }[] = [
  { code: 'ADMIN', name: 'ผู้ดูแลระบบ', description: 'จัดการผู้ใช้ สิทธิ์ และตั้งค่าระบบ', perms: 'ALL' },
  { code: 'ASSET_TEAM', name: 'ทีมสินทรัพย์', description: 'บริหารทะเบียนสินทรัพย์ ตรวจสอบและอนุมัติขั้นต้น',
    perms: ['asset.view', 'asset.create', 'asset.edit', 'asset.status', 'transfer.view', 'transfer.create', 'disposal.view', 'disposal.create', 'approval.act', 'count.view', 'count.scan', 'count.manage', 'report.view', 'audit.view', 'master.manage', 'attachment.upload'] },
  { code: 'FIN_MGR', name: 'ผู้จัดการฝ่ายการเงิน', description: 'อนุมัติการสร้างสินทรัพย์',
    perms: ['asset.view', 'transfer.view', 'disposal.view', 'approval.act', 'count.view', 'report.view', 'audit.view'] },
  { code: 'DEPT_MGR', name: 'ผู้จัดการแผนก', description: 'อนุมัติการรับโอน และการจำหน่ายของแผนกตนเอง',
    perms: ['asset.view', 'asset.create', 'transfer.view', 'transfer.create', 'disposal.view', 'disposal.create', 'approval.act', 'count.view', 'count.scan', 'report.view', 'attachment.upload'] },
  { code: 'CFO', name: 'CFO', description: 'ผู้บริหารสูงสุดฝ่ายการเงิน', perms: ['asset.view', 'transfer.view', 'disposal.view', 'approval.act', 'count.view', 'report.view', 'audit.view'] },
  { code: 'CEO', name: 'CEO', description: 'ผู้บริหารสูงสุด', perms: ['asset.view', 'transfer.view', 'disposal.view', 'approval.act', 'count.view', 'report.view', 'audit.view'] },
  { code: 'USER', name: 'ผู้ใช้งานทั่วไป (ผู้ร้องขอ)', description: 'ขอสร้าง โอนย้าย จำหน่ายสินทรัพย์ และช่วยนับ',
    perms: ['asset.view', 'asset.create', 'transfer.view', 'transfer.create', 'disposal.view', 'disposal.create', 'count.view', 'count.scan', 'attachment.upload'] },
  { code: 'AUDITOR', name: 'ผู้ตรวจสอบ', description: 'ดูข้อมูลทั้งหมดแบบอ่านอย่างเดียว', perms: ['asset.view', 'transfer.view', 'disposal.view', 'count.view', 'report.view', 'audit.view'] },
];

async function main() {
  if (await prisma.user.findUnique({ where: { username: 'admin' } })) {
    console.log('Seed already applied — skipping (use `npm run db:reset` to start over).');
    return;
  }

  // Permissions & roles
  for (const code of ALL_PERMISSIONS) {
    await prisma.permission.create({ data: { code, name: PERMISSIONS[code].name, module: PERMISSIONS[code].module } });
  }
  const perms = await prisma.permission.findMany();
  const roles: Record<string, number> = {};
  for (const r of ROLES) {
    const role = await prisma.role.create({ data: { code: r.code, name: r.name, description: r.description, isSystem: true } });
    roles[r.code] = role.id;
    const list = r.perms === 'ALL' ? perms : perms.filter((p) => (r.perms as string[]).includes(p.code));
    await prisma.rolePermission.createMany({ data: list.map((p) => ({ roleId: role.id, permissionId: p.id })) });
  }

  // Approval matrix (ตามข้อกำหนด)
  const matrix: [string, number, string, string, 'ANY' | 'DEST_DEPARTMENT' | 'ASSET_DEPARTMENT'][] = [
    ['ASSET_CREATE', 1, 'ทีมสินทรัพย์ตรวจสอบ', 'ASSET_TEAM', 'ANY'],
    ['ASSET_CREATE', 2, 'ผู้จัดการฝ่ายการเงินอนุมัติ', 'FIN_MGR', 'ANY'],
    ['ASSET_TRANSFER', 1, 'แผนกที่รับยืนยันรับโอน', 'DEPT_MGR', 'DEST_DEPARTMENT'],
    ['ASSET_TRANSFER', 2, 'ทีมสินทรัพย์ยืนยัน', 'ASSET_TEAM', 'ANY'],
    ['ASSET_DISPOSAL', 1, 'ทีมสินทรัพย์ตรวจสอบ', 'ASSET_TEAM', 'ANY'],
    ['ASSET_DISPOSAL', 2, 'ผู้จัดการแผนกอนุมัติ', 'DEPT_MGR', 'ASSET_DEPARTMENT'],
    ['ASSET_DISPOSAL', 3, 'CFO อนุมัติ', 'CFO', 'ANY'],
    ['ASSET_DISPOSAL', 4, 'CEO อนุมัติ', 'CEO', 'ANY'],
  ];
  for (const [docType, stepNo, stepName, role, scope] of matrix) {
    await prisma.approvalMatrix.create({ data: { docType: docType as never, stepNo, stepName, roleId: roles[role], scope } });
  }

  // Organisation
  const company = await prisma.company.create({ data: { code: 'C001', name: 'บริษัท ตัวอย่าง จำกัด (มหาชน)', taxId: '0105500000000' } });
  const buHQ = await prisma.businessUnit.create({ data: { code: 'BU-HQ', name: 'สำนักงานใหญ่', companyId: company.id } });
  const buOps = await prisma.businessUnit.create({ data: { code: 'BU-OPS', name: 'ฝ่ายปฏิบัติการ', companyId: company.id } });
  const deptDefs = [
    ['IT', 'เทคโนโลยีสารสนเทศ', buHQ.id], ['FIN', 'บัญชีและการเงิน', buHQ.id], ['HR', 'ทรัพยากรบุคคล', buHQ.id],
    ['ADM', 'ธุรการ', buHQ.id], ['PRD', 'ฝ่ายผลิต', buOps.id], ['WH', 'คลังสินค้า', buOps.id],
  ] as const;
  const depts: Record<string, { id: number; cc: number }> = {};
  for (const [code, name, bu] of deptDefs) {
    const d = await prisma.department.create({ data: { code, name, businessUnitId: bu } });
    const cc = await prisma.costCenter.create({ data: { code: `CC-${code}`, name: `ศูนย์ต้นทุน${name}`, departmentId: d.id } });
    depts[code] = { id: d.id, cc: cc.id };
  }
  const locDefs = [
    ['HQ-5F', 'สำนักงานใหญ่ ชั้น 5', 'อาคาร A', '5'], ['HQ-6F', 'สำนักงานใหญ่ ชั้น 6', 'อาคาร A', '6'],
    ['HQ-SRV', 'ห้อง Server', 'อาคาร A', '3'], ['FAC-1', 'โรงงาน 1', 'อาคารผลิต', '1'], ['WH-1', 'คลังสินค้า 1', 'อาคารคลัง', '1'],
  ] as const;
  const locs: Record<string, number> = {};
  for (const [code, name, building, floor] of locDefs) {
    locs[code] = (await prisma.location.create({ data: { code, name, building, floor } })).id;
  }

  // Asset structure
  const sl = await prisma.depreciationMethod.create({ data: { code: 'SL', name: 'เส้นตรง (Straight-line)', description: '(ราคาทุน - ค่าซาก) / อายุการใช้งาน' } });
  await prisma.depreciationMethod.create({ data: { code: 'DDB', name: 'ยอดลดลงทวีคูณ (Double-declining)', description: 'อัตรา 2/อายุ คูณมูลค่าตามบัญชีคงเหลือ' } });
  const none = await prisma.depreciationMethod.create({ data: { code: 'NONE', name: 'ไม่คิดค่าเสื่อม', description: 'เช่น ที่ดิน' } });
  const classDefs = [
    ['LND', 'ที่ดิน', '1210', 1200, none.id], ['BLD', 'อาคารและสิ่งปลูกสร้าง', '1220', 240, sl.id],
    ['MCH', 'เครื่องจักรและอุปกรณ์', '1230', 120, sl.id], ['VEH', 'ยานพาหนะ', '1240', 60, sl.id],
    ['COM', 'คอมพิวเตอร์และอุปกรณ์', '1250', 36, sl.id], ['FUR', 'เครื่องตกแต่งและเครื่องใช้สำนักงาน', '1260', 60, sl.id],
  ] as const;
  const classes: Record<string, number> = {};
  for (const [code, name, gl, life, dm] of classDefs) {
    classes[code] = (await prisma.assetClass.create({ data: { code, name, glAccount: gl, defaultUsefulLife: life, defaultDepMethodId: dm } })).id;
  }
  const catDefs = [['COM-NB', 'โน้ตบุ๊ก', 'COM'], ['COM-PC', 'คอมพิวเตอร์ตั้งโต๊ะ', 'COM'], ['COM-SV', 'เซิร์ฟเวอร์', 'COM'], ['COM-PR', 'เครื่องพิมพ์', 'COM'],
    ['FUR-DK', 'โต๊ะทำงาน', 'FUR'], ['FUR-CH', 'เก้าอี้', 'FUR'], ['FUR-AC', 'เครื่องปรับอากาศ', 'FUR'], ['VEH-CAR', 'รถยนต์', 'VEH'], ['VEH-FL', 'รถยก', 'VEH'], ['MCH-PR', 'เครื่องจักรผลิต', 'MCH']] as const;
  const cats: Record<string, number> = {};
  for (const [code, name, cls] of catDefs) cats[code] = (await prisma.assetCategory.create({ data: { code, name, classId: classes[cls] } })).id;

  // Users
  const hash = await bcrypt.hash(DEFAULT_PASSWORD, 10);
  const userDefs = [
    ['admin', 'ผู้ดูแลระบบ', 'ADMIN', 'IT'], ['asset1', 'สมชาย ทีมสินทรัพย์', 'ASSET_TEAM', 'FIN'], ['asset2', 'สมศรี ทีมสินทรัพย์', 'ASSET_TEAM', 'FIN'],
    ['finmgr', 'วิภา ผู้จัดการการเงิน', 'FIN_MGR', 'FIN'], ['mgr.it', 'ธนา ผู้จัดการ IT', 'DEPT_MGR', 'IT'], ['mgr.hr', 'กมล ผู้จัดการ HR', 'DEPT_MGR', 'HR'],
    ['mgr.prd', 'ประสิทธิ์ ผู้จัดการผลิต', 'DEPT_MGR', 'PRD'], ['cfo', 'อนันต์ CFO', 'CFO', 'FIN'], ['ceo', 'ศักดิ์ชัย CEO', 'CEO', 'ADM'],
    ['user.it', 'นภา พนักงาน IT', 'USER', 'IT'], ['user.hr', 'มานี พนักงาน HR', 'USER', 'HR'], ['auditor', 'ผู้ตรวจสอบภายใน', 'AUDITOR', 'FIN'],
  ] as const;
  const users: Record<string, number> = {};
  for (const [username, fullName, role, dept] of userDefs) {
    users[username] = (await prisma.user.create({ data: { username, fullName, passwordHash: hash, roleId: roles[role], departmentId: depts[dept].id, email: `${username}@example.com` } })).id;
  }

  // Sample registered assets (ขึ้นทะเบียนแล้ว — บันทึกประวัติการอนุมัติแบบนำเข้าข้อมูลตั้งต้น)
  type A = [string, string, string | null, string, string, number, string, string | null, string | null, string | null];
  const samples: A[] = [
    ['COM', 'Notebook Dell Latitude 7440', 'COM-NB', 'IT', 'HQ-5F', 45900, '2024-03-15', 'Dell', 'Latitude 7440', 'user.it'],
    ['COM', 'Notebook Lenovo ThinkPad T14', 'COM-NB', 'IT', 'HQ-5F', 42500, '2024-06-01', 'Lenovo', 'T14 Gen 4', 'mgr.it'],
    ['COM', 'Notebook HP EliteBook 840', 'COM-NB', 'HR', 'HQ-6F', 39900, '2023-11-20', 'HP', 'EliteBook 840 G10', 'user.hr'],
    ['COM', 'Server Dell PowerEdge R760', 'COM-SV', 'IT', 'HQ-SRV', 685000, '2023-01-10', 'Dell', 'PowerEdge R760', null],
    ['COM', 'Server HPE ProLiant DL380', 'COM-SV', 'IT', 'HQ-SRV', 520000, '2022-07-05', 'HPE', 'DL380 Gen10', null],
    ['COM', 'PC Desktop HP ProDesk', 'COM-PC', 'FIN', 'HQ-6F', 28500, '2022-02-14', 'HP', 'ProDesk 600', null],
    ['COM', 'PC Desktop HP ProDesk', 'COM-PC', 'FIN', 'HQ-6F', 28500, '2022-02-14', 'HP', 'ProDesk 600', null],
    ['COM', 'เครื่องพิมพ์ Canon imageRUNNER', 'COM-PR', 'ADM', 'HQ-5F', 125000, '2021-09-01', 'Canon', 'iR-ADV C5840', null],
    ['FUR', 'โต๊ะประชุม 12 ที่นั่ง', 'FUR-DK', 'ADM', 'HQ-6F', 38000, '2020-05-10', null, null, null],
    ['FUR', 'เครื่องปรับอากาศ Daikin 36000 BTU', 'FUR-AC', 'ADM', 'HQ-5F', 56000, '2021-04-01', 'Daikin', 'FTKM36', null],
    ['FUR', 'เครื่องปรับอากาศ Daikin 36000 BTU', 'FUR-AC', 'ADM', 'HQ-6F', 56000, '2021-04-01', 'Daikin', 'FTKM36', null],
    ['FUR', 'เก้าอี้ผู้บริหาร Ergonomic', 'FUR-CH', 'HR', 'HQ-6F', 15900, '2023-08-01', 'Herman Miller', 'Aeron', null],
    ['VEH', 'รถยนต์ Toyota Camry', 'VEH-CAR', 'ADM', 'HQ-5F', 1450000, '2022-10-01', 'Toyota', 'Camry 2.5 HEV', 'ceo'],
    ['VEH', 'รถยก Toyota Forklift 2.5T', 'VEH-FL', 'WH', 'WH-1', 780000, '2021-01-15', 'Toyota', '8FD25', null],
    ['MCH', 'เครื่องฉีดพลาสติก 250 ตัน', 'MCH-PR', 'PRD', 'FAC-1', 3200000, '2020-03-01', 'Haitian', 'MA2500', 'mgr.prd'],
    ['MCH', 'เครื่องอัดลม Atlas Copco', 'MCH-PR', 'PRD', 'FAC-1', 650000, '2021-06-01', 'Atlas Copco', 'GA37', null],
    ['MCH', 'สายพานลำเลียงอัตโนมัติ', 'MCH-PR', 'WH', 'WH-1', 420000, '2022-04-01', null, null, null],
    ['BLD', 'อาคารคลังสินค้า 1', null, 'WH', 'WH-1', 12500000, '2018-01-01', null, null, null],
    ['LND', 'ที่ดินโรงงาน โฉนด 12345', null, 'ADM', 'FAC-1', 25000000, '2015-01-01', null, null, null],
  ];
  const ddb = await prisma.depreciationMethod.findUniqueOrThrow({ where: { code: 'DDB' } });
  let seq: Record<string, number> = {};
  for (const [i, s] of samples.entries()) {
    const [cls, name, cat, dept, loc, cost, acq, brand, model, cust] = s;
    const cdef = classDefs.find((c) => c[0] === cls)!;
    const year = new Date(acq).getFullYear();
    const key = `${cls}-${year}`;
    seq[key] = (seq[key] ?? 0) + 1;
    const assetNo = `${key}-${String(seq[key]).padStart(5, '0')}`;
    const a = await prisma.asset.create({
      data: {
        assetNo, name, classId: classes[cls], categoryId: cat ? cats[cat] : null, companyId: company.id, departmentId: depts[dept].id, costCenterId: depts[dept].cc,
        locationId: locs[loc], custodianId: cust ? users[cust] : null, acquisitionDate: new Date(acq), cost: new Prisma.Decimal(cost),
        salvageValue: new Prisma.Decimal(cls === 'LND' ? 0 : 1), usefulLifeMonths: cdef[3], depMethodId: cls === 'VEH' && i % 2 ? ddb.id : cdef[4],
        inventoryNo: `INV-${String(i + 1).padStart(5, '0')}`, serialNo: brand ? `SN${100000 + i}` : null, brand, model,
        status: 'ACTIVE', createStatus: 'APPROVED', createStep: 2, createdById: users.asset1,
      },
    });
    await prisma.approvalHistory.create({ data: { docType: 'ASSET_CREATE', docId: a.id, docNo: assetNo, stepNo: 0, stepName: 'นำเข้าข้อมูลตั้งต้น', action: 'SUBMIT', comment: 'Opening balance (seed)', actorId: users.asset1 } });
    await prisma.assetMovement.create({
      data: { assetId: a.id, movementType: 'CREATE', refDocType: 'ASSET_CREATE', refDocNo: assetNo, toStatus: 'ACTIVE', toDepartmentId: a.departmentId, toLocationId: a.locationId, toCostCenterId: a.costCenterId, toCustodianId: a.custodianId, amount: a.cost, remark: 'ยอดยกมา (นำเข้าข้อมูลตั้งต้น)', createdById: users.asset1, movementDate: a.acquisitionDate },
    });
  }
  for (const [key, n] of Object.entries(seq)) await prisma.docSequence.create({ data: { key, lastNo: n } });

  await prisma.systemSetting.createMany({ data: [
    { key: 'org.name', value: 'บริษัท ตัวอย่าง จำกัด (มหาชน)' },
    { key: 'fiscal.startMonth', value: '1' },
    { key: 'count.defaultMarkLost', value: 'false' },
  ] });
  await prisma.auditLog.create({ data: { action: 'SEED', entityType: 'System', summary: 'ติดตั้งข้อมูลตั้งต้นของระบบ' } });
  seq = {};
  console.log(`Seed completed. Users: ${userDefs.map((u) => u[0]).join(', ')}  /  password: ${DEFAULT_PASSWORD}`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
