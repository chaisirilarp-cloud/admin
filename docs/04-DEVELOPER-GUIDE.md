# 4. คู่มือการพัฒนาต่อ

## 4.1 สถาปัตยกรรม

```
Browser ──► Next.js (App Router)
              ├─ middleware.ts          ตรวจ JWT cookie ทุก request (ไม่ล็อกอิน → /login)
              ├─ app/(app)/**/page.tsx  Server Components: requirePage(perm) → query → render
              ├─ actions/*.ts           Server Actions: requireActor(perm) → service → revalidate/redirect
              └─ app/api/*              ดาวน์โหลดไฟล์แนบ, export CSV, health
                     │
                     ▼
            server/services/*.ts         Business logic (ไม่ import next/* → ทดสอบตรงได้)
              ├─ server/approval.ts      Approval engine (อ่าน approval_matrix)
              ├─ server/audit.ts         writeAudit() + diff()
              ├─ server/docno.ts         เลขเอกสารต่อเนื่อง (atomic upsert)
              └─ server/attachments.ts   บันทึกไฟล์ + sha256 + allow-list
                     │  Prisma ($transaction)
                     ▼
              PostgreSQL  (+ CHECK, partial unique, append-only triggers)
```

**หลักการสำคัญ**

1. **ทุกธุรกรรมอยู่ใน `prisma.$transaction` เดียว**: เปลี่ยนสถานะ + movement + approval history + audit log + ไฟล์แนบ จะสำเร็จหรือล้มเหลวพร้อมกัน
2. **Service รับ `Actor` เป็นพารามิเตอร์แรก** และตรวจสิทธิ์เอง (`assertCan`) จึงปลอดภัยแม้ถูกเรียกจากช่องทางอื่นในอนาคต (REST API, job)
3. **ป้องกันการทำงานพร้อมกัน** ด้วย conditional update เช่น `updateMany({ where: { id, status: 'PENDING', currentStep } })`
   แล้วตรวจ `count === 1` และใช้ `version` (optimistic locking) ตอนแก้ไขสินทรัพย์
4. **ไม่เก็บค่าที่คำนวณได้**: ค่าเสื่อม/NBV คำนวณสดจาก `lib/depreciation.ts` ยกเว้นตอนจำหน่ายที่ต้อง snapshot
5. **ไม่ลบข้อมูลธุรกิจ**: master data ใช้ `isActive`, ไฟล์แนบใช้ `isDeleted`, ตารางประวัติเป็น append-only ระดับฐานข้อมูล
6. **ข้อความผิดพลาดภาษาไทย**: โยน `AppError('ข้อความ')` จาก service แล้ว `runAction()` แปลงเป็นข้อความบนฟอร์มให้เอง
   (รวมถึง Zod/Prisma errors ใน `lib/errors.ts`)

## 4.2 โครงสร้างโค้ดตามโมดูล

| โมดูล | Service | Actions | หน้าจอ |
|---|---|---|---|
| สินทรัพย์ | `services/assets.ts` | `actions/assets.ts` | `assets/`, `assets/new`, `assets/[id]`, `assets/[id]/edit`, `assets/[id]/label` |
| โอนย้าย | `services/transfers.ts` | `actions/transactions.ts` | `transfers/**` |
| จำหน่าย/ตัดบัญชี | `services/disposals.ts` | `actions/transactions.ts` | `disposals/**` |
| อนุมัติ | `services/approvals.ts`, `server/approval.ts` | `actions/transactions.ts` | `approvals/`, `components/ApprovalPanel.tsx` |
| นับสินทรัพย์ | `services/counts.ts` | `actions/counts.ts` | `counts/**`, `components/ScanForm.tsx` |
| รายงาน/แดชบอร์ด | `services/reports.ts` | – | `page.tsx`, `reports/`, `movements/`, `api/export/[type]` |
| ข้อมูลพื้นฐาน | `services/master.ts` (config-driven) | `actions/admin.ts` | `settings/master/[entity]` |
| ผู้ใช้/สิทธิ์/ตั้งค่า | `services/users.ts` | `actions/admin.ts`, `actions/auth.ts` | `admin/**`, `settings/**`, `profile/`, `login/` |
| เอกสารแนบ | `server/attachments.ts` | `actions/transactions.ts` | `components/Attachments.tsx`, `api/attachments/[id]` |
| Audit | `server/audit.ts` | – | `audit/` |

## 4.3 สูตรการเพิ่มฟีเจอร์ที่พบบ่อย

### เพิ่มสิทธิ์ใหม่
1. เพิ่มรหัสใน `src/lib/permissions.ts`
2. เพิ่มแถวในตาราง `permission` (เขียน migration แบบ `INSERT … ON CONFLICT DO NOTHING` หรือเพิ่มใน seed สำหรับระบบใหม่)
3. ใช้ `requirePage('x.y')` ในหน้า และ `requireActor('x.y')` / `assertCan(actor,'x.y')` ใน action/service
4. ผู้ดูแลระบบติ๊กให้บทบาทที่ต้องการในหน้า **บทบาทและสิทธิ์**

### เพิ่มตารางข้อมูลพื้นฐาน (เช่น ผู้ขาย/Vendor)
1. เพิ่ม model ใน `schema.prisma` (มี `code` unique, `name`, `isActive`) แล้วรัน `npx prisma migrate dev --name add_vendor`
2. เพิ่ม entry ใน `MASTER` ที่ `src/server/services/master.ts` ระบุ `fields` ได้หน้าจอ CRUD + audit ทันทีโดยไม่ต้องเขียนหน้าใหม่

### เพิ่มประเภทเอกสารที่ต้องอนุมัติ
1. เพิ่มค่าใน enum `DocType` และตั้งค่าแถวใน `approval_matrix`
2. ตารางเอกสารต้องมี `status DocStatus`, `currentStep Int`, `requestedById`
3. เขียน service ตามแบบ `transfers.ts`: `create…` (lock สินทรัพย์ + `recordApproval SUBMIT`), `actOn…` (`assertEligible` → conditional update → `recordApproval` → ขั้นสุดท้ายเรียก `complete…`), `cancel…`
4. เพิ่ม case ใน `services/approvals.ts` (`myInbox`, `act`) แล้วใช้ `<ApprovalPanel>` ในหน้าเอกสาร

### เพิ่มวิธีคิดค่าเสื่อม
เพิ่ม branch ตาม `methodCode` ใน `src/lib/depreciation.ts` แล้วเพิ่มแถวใน `depreciation_method` พร้อมเขียน test ใน `tests/workflow.test.ts`

### เพิ่มรายงาน
เขียน query ใน `services/reports.ts` → เพิ่มแท็บใน `app/(app)/reports/page.tsx` → เพิ่ม case ใน `api/export/[type]/route.ts` สำหรับ CSV

## 4.4 การทดสอบ

- `tests/workflow.test.ts`: integration tests เรียก service จริงบนฐานข้อมูลทดสอบ (`npm test` สร้าง `<db>_test` ใหม่ทุกครั้ง)
  เมื่อเพิ่มกฎธุรกิจ ให้เพิ่ม test ทั้งกรณีสำเร็จและกรณีที่ต้องถูกปฏิเสธ
- `scripts/e2e-smoke.mjs`: ทดสอบผ่านเบราว์เซอร์จริง (สร้าง → อนุมัติ 2 ขั้น → โอนย้าย 2 ขั้น → ทุกหน้า → CSV → นับ → RBAC)
- ก่อน merge: `npm run typecheck && npm test && npm run build`

## 4.5 ข้อจำกัดที่ทราบใน Phase 1 และข้อเสนอปรับปรุง

| เรื่อง | สถานะปัจจุบัน | ข้อเสนอ |
|---|---|---|
| ไฟล์แนบ | เก็บบนดิสก์ (`UPLOAD_DIR`); ถ้า transaction ล้มหลังเขียนไฟล์ อาจมีไฟล์กำพร้า (ไม่กระทบข้อมูล) | ย้ายไป S3/MinIO ผ่าน interface เดียวกับ `saveAttachment` + งานล้างไฟล์กำพร้า |
| ค่าเสื่อม | คำนวณสด (full-month convention) ไม่ลงบัญชีรายเดือน | เพิ่มตาราง `depreciation_run` / `depreciation_entry` ปิดงวดรายเดือนและส่ง GL |
| การจำหน่ายบางส่วน / แยก-รวมสินทรัพย์ | ยังไม่รองรับ | เพิ่ม `parentAssetId` และ partial disposal |
| ผู้ใช้หลายบทบาท / มอบอำนาจแทน | 1 ผู้ใช้ 1 บทบาท | ตาราง `user_role` และ `delegation(fromUser, toUser, period)` |
| แจ้งเตือน | แสดงในระบบ (ตัวเลขรออนุมัติ) | ส่งอีเมล/LINE/Teams เมื่อมีเอกสารถึงขั้นตนเอง |
| บาร์โค้ด/QR | ป้ายเป็นข้อความ + รองรับเครื่องสแกนแบบคีย์บอร์ด | สร้าง QR/Code128 บนป้าย และสแกนด้วยกล้องมือถือ (เช่น `@zxing/browser`) |
| SSO | ล็อกอินด้วยรหัสผ่านในระบบ | เชื่อม Azure AD / Google Workspace ผ่าน OIDC |
| นำเข้าข้อมูลจำนวนมาก | seed script | หน้านำเข้า Excel/CSV พร้อมตรวจสอบและ preview |
| ปีบัญชี | ค่า `fiscal.startMonth` ถูกเก็บไว้แต่ยังไม่ได้ใช้ | ใช้กำหนดช่วงรายงานและงวดค่าเสื่อม |
| ประสิทธิภาพรายงาน | คำนวณ NBV ในหน่วยความจำ (เหมาะกับหลักหมื่นรายการ) | materialized view / ตาราง snapshot รายเดือน เมื่อเกินแสนรายการ |

## 4.6 แนวทาง Phase 2: AuC และ IA-WIP

**โครงการระหว่างก่อสร้าง (Asset under Construction, AuC)**
- ตารางใหม่: `auc_project` (รหัสโครงการ งบประมาณ แผนก ศูนย์ต้นทุน สถานะ วันที่เริ่ม/เสร็จ) และ `auc_cost_entry`
  (วันที่ เลขที่เอกสาร ผู้ขาย จำนวนเงิน ไฟล์แนบ) สะสมต้นทุนโดยไม่คิดค่าเสื่อม
- **Settlement**: เมื่อโครงการเสร็จ แปลงต้นทุนสะสมเป็นสินทรัพย์ 1 หรือหลายรายการ (`auc_settlement` → สร้าง `asset_master`
  ผ่าน `createAsset()` โดย `refDocType = 'AUC_SETTLEMENT'`)
- เพิ่ม `DocType` เช่น `AUC_CAPITALIZE` เพื่อใช้ approval engine เดิม และเพิ่ม `MovementType` = `CAPITALIZE`

**งานระหว่างทำ (IA-WIP, Intangible Asset Work-in-Progress)**
- โครงสร้างคล้าย AuC (`ia_wip_project`, `ia_wip_cost_entry`) แต่ settlement ไปยัง Asset Class ประเภทสินทรัพย์ไม่มีตัวตน
  (เช่น ซอฟต์แวร์ ใช้วิธีตัดจำหน่าย SL)
- ควรแยก Asset Class “สินทรัพย์ไม่มีตัวตน” และเพิ่มฟิลด์ `isIntangible` เพื่อไม่ให้นำไปนับในการนับสินทรัพย์

**สิ่งที่ใช้ซ้ำได้ทันที**: approval engine (`server/approval.ts`), audit (`writeAudit`), เลขเอกสาร (`nextDocNo`),
ไฟล์แนบ (`saveAttachments` เพิ่ม entityType `AUC`/`IA_WIP`), รูปแบบ service + action + page เดิม

## 4.7 ข้อควรระวังด้านความปลอดภัย

- ห้ามเปิดเผย `AUTH_SECRET`; เปลี่ยนค่าจะทำให้ทุก session หมดอายุทันที
- Session ตรวจสถานะผู้ใช้และสิทธิ์จากฐานข้อมูลทุก request ดังนั้นการปิดบัญชีหรือเปลี่ยนสิทธิ์มีผลทันที
- ไฟล์แนบตรวจ MIME allow-list + ขนาด, เก็บด้วยชื่อ UUID, ส่งกลับด้วย `X-Content-Type-Options: nosniff`
- CSV export ป้องกัน formula injection (ขึ้นต้นด้วย `= + - @`)
- Redirect หลังล็อกอิน/flash ยอมรับเฉพาะ path ภายใน (`/…` ไม่ใช่ `//…`)
- Server Actions ของ Next.js มีการตรวจ Origin ป้องกัน CSRF ในตัว
