# 1. โครงสร้างฐานข้อมูล

ฐานข้อมูล: **PostgreSQL 16** จัดการ schema ด้วย **Prisma** (`prisma/schema.prisma`)
Migrations อยู่ที่ `prisma/migrations/`:

- `…_init` — สร้างตารางทั้งหมด
- `…_integrity_guards` — กฎที่บังคับระดับฐานข้อมูล (ดูหัวข้อ 1.4)

## 1.1 ภาพรวมความสัมพันธ์ (ER Diagram)

```mermaid
erDiagram
  company ||--o{ business_unit : has
  business_unit ||--o{ department : has
  department ||--o{ cost_center : has
  department ||--o{ app_user : employs
  role ||--o{ app_user : assigned
  role ||--o{ role_permission : grants
  permission ||--o{ role_permission : in
  role ||--o{ approval_matrix : approves

  asset_class ||--o{ asset_category : has
  depreciation_method ||--o{ asset_class : default
  asset_class ||--o{ asset_master : classifies
  asset_category ||--o{ asset_master : categorises
  company ||--o{ asset_master : owns
  department ||--o{ asset_master : uses
  cost_center ||--o{ asset_master : charged
  location ||--o{ asset_master : located
  app_user ||--o{ asset_master : custodian
  depreciation_method ||--o{ asset_master : depreciates

  asset_master ||--o{ asset_transfer : "transferred by"
  asset_master ||--o{ asset_disposal : "disposed by"
  asset_master ||--o{ asset_movement : "ledger"
  location ||--o{ physical_count_header : "counted at"
  physical_count_header ||--o{ physical_count_detail : lines
  asset_master ||--o{ physical_count_detail : counted

  app_user ||--o{ approval_history : acts
  app_user ||--o{ audit_log : performs
  app_user ||--o{ attachment : uploads
```

`approval_history` และ `attachment` อ้างอิงเอกสารแบบ polymorphic ผ่าน (`docType`,`docId`) และ (`entityType`,`entityId`)

## 1.2 ตารางหลัก 15 ตาราง (MVP)

| # | ตาราง (ข้อกำหนด) | ชื่อจริงใน DB | หน้าที่ |
|---|---|---|---|
| 1 | Asset_Master | `asset_master` | ทะเบียนสินทรัพย์ |
| 2 | Asset_Class | `asset_class` | ประเภทสินทรัพย์ + ค่าเริ่มต้นอายุ/วิธีคิดค่าเสื่อม |
| 3 | Location | `location` | ที่ตั้ง |
| 4 | Department | `department` | แผนก |
| 5 | Cost_Center | `cost_center` | ศูนย์ต้นทุน (สังกัดแผนก) |
| 6 | User | `app_user` | ผู้ใช้ (ใช้ชื่อ `app_user` เพราะ `user` เป็นคำสงวนใน PostgreSQL) |
| 7 | Role | `role` | บทบาท |
| 8 | Asset_Transfer | `asset_transfer` | คำขอโอนย้าย |
| 9 | Asset_Movement | `asset_movement` | สมุดความเคลื่อนไหว (append-only) |
| 10 | Asset_Disposal | `asset_disposal` | คำขอจำหน่าย/ตัดบัญชี |
| 11 | Physical_Count_Header | `physical_count_header` | หัวรอบการนับ |
| 12 | Physical_Count_Detail | `physical_count_detail` | รายการนับ |
| 13 | Approval_History | `approval_history` | ประวัติการอนุมัติ (append-only) |
| 14 | Attachment | `attachment` | เอกสารแนบ/รูปภาพ |
| 15 | Audit_Log | `audit_log` | ประวัติการทำงาน (append-only) |

**ตารางสนับสนุน** (ตามข้อกำหนดข้อมูลพื้นฐาน): `company`, `business_unit`, `asset_category`, `depreciation_method`,
`permission`, `role_permission`, `approval_matrix`, `doc_sequence`, `system_setting`

## 1.3 คำอธิบายรายตาราง

### asset_master — ทะเบียนสินทรัพย์
| คอลัมน์ | ชนิด | คำอธิบาย |
|---|---|---|
| id | serial PK | |
| assetNo | varchar(30) **unique** | เลขที่สินทรัพย์ `{รหัสประเภท}-{ปีที่ได้มา}-{ลำดับ 5 หลัก}` ออกอัตโนมัติ |
| name, description | | ชื่อ/รายละเอียด |
| classId → asset_class, categoryId → asset_category | | ประเภท/หมวดหมู่ (หมวดหมู่ต้องอยู่ใต้ประเภทเดียวกัน) |
| companyId, departmentId, costCenterId, locationId | FK | สังกัดและที่ตั้งปัจจุบัน |
| custodianId → app_user | FK null | ผู้ดูแล |
| acquisitionDate | date | วันที่ได้มา |
| cost, salvageValue | numeric(18,2) | ราคาทุน, มูลค่าคงเหลือ (ซาก) |
| usefulLifeMonths | int | อายุการใช้งาน (เดือน) |
| depMethodId → depreciation_method | FK | วิธีคิดค่าเสื่อม |
| inventoryNo | varchar(50) **unique** | หมายเลขครุภัณฑ์ |
| serialNo, brand, model | | ซีเรียล (unique ต่อบริษัท), ยี่ห้อ, รุ่น |
| imageAttachmentId | int null | รูปภาพหลัก (อ้าง attachment) |
| status | enum AssetStatus | `DRAFT` รออนุมัติสร้าง · `ACTIVE` ใช้งาน · `IN_TRANSFER` ระหว่างโอน · `PENDING_DISPOSAL` รอจำหน่าย · `UNDER_REPAIR` ซ่อมแซม · `LOST` สูญหาย · `DISPOSED` จำหน่ายแล้ว · `WRITTEN_OFF` ตัดบัญชีแล้ว · `REJECTED` ไม่อนุมัติ |
| statusBeforeLock | enum null | สถานะเดิมก่อนถูกล็อกโดยธุรกรรม ใช้คืนค่าเมื่อไม่อนุมัติ/ยกเลิก |
| createStatus, createStep | | สถานะและขั้นอนุมัติของคำขอสร้าง |
| disposedAt | date null | วันที่จำหน่าย/ตัดบัญชี |
| version | int | Optimistic locking เพิ่มทุกครั้งที่แก้ไข |
| createdById, createdAt, updatedAt | | |

ไม่เก็บค่าเสื่อมสะสมในตาราง เพราะคำนวณจากข้อมูลบัญชีได้ ณ วันที่ใดก็ได้ (`src/lib/depreciation.ts`) ทำให้ไม่มีข้อมูลซ้ำซ้อน
ยกเว้นตอนจำหน่าย ซึ่ง snapshot มูลค่าไว้ใน `asset_disposal`

### asset_class / asset_category / depreciation_method
- `asset_class`: `code` (ใช้เป็น prefix เลขที่สินทรัพย์), `glAccount`, `defaultUsefulLife` (เดือน), `defaultDepMethodId`
- `asset_category`: หมวดย่อยภายใต้ `classId`
- `depreciation_method`: `code` = `SL` (เส้นตรง) / `DDB` (ยอดลดลงทวีคูณ) / `NONE` (ไม่คิด เช่น ที่ดิน)

### company / business_unit / department / cost_center / location
ลำดับชั้นองค์กร: Company → Business Unit → Department → Cost Center
`cost_center.departmentId` ใช้ตรวจว่าศูนย์ต้นทุนที่เลือกสังกัดแผนกที่เลือกจริง ทุกตารางมี `code` unique และ `isActive`
(ไม่มีการลบจริง ใช้การปิดใช้งานแทน เพื่อไม่ให้ข้อมูลอ้างอิงขาดหาย)

### app_user / role / permission / role_permission
- ผู้ใช้ 1 คน มี 1 บทบาท (`roleId`) และสังกัด 1 แผนก (`departmentId`) ซึ่งใช้ตัดสินสิทธิ์อนุมัติตามแผนก
- `passwordHash` = bcrypt (cost 10)
- `permission.code` เช่น `asset.create`, `approval.act` (รายการเต็มอยู่ใน `src/lib/permissions.ts`)
- `role_permission` คือตาราง many-to-many ระหว่างบทบาทกับสิทธิ์

### approval_matrix — ลำดับการอนุมัติ
| คอลัมน์ | คำอธิบาย |
|---|---|
| docType | `ASSET_CREATE` / `ASSET_TRANSFER` / `ASSET_DISPOSAL` |
| stepNo | ลำดับขั้น (unique ต่อ docType), ขั้น 0 = ผู้ร้องขอ (ไม่ต้องตั้งค่า) |
| roleId | บทบาทที่อนุมัติขั้นนี้ |
| scope | `ANY` ใครก็ได้ในบทบาทนี้ · `DEST_DEPARTMENT` ต้องอยู่แผนกปลายทาง · `ASSET_DEPARTMENT` ต้องอยู่แผนกเจ้าของสินทรัพย์ |
| minAmount | ขั้นนี้ใช้เฉพาะเมื่อราคาทุน ≥ ค่านี้ (null = ใช้เสมอ) |

ค่าตั้งต้นตามข้อกำหนด:
- สร้าง: ทีมสินทรัพย์ → ผู้จัดการฝ่ายการเงิน
- โอนย้าย: ผู้จัดการแผนกที่รับ (DEST_DEPARTMENT) → ทีมสินทรัพย์
- จำหน่าย/ตัดบัญชี: ทีมสินทรัพย์ → ผู้จัดการแผนก (ASSET_DEPARTMENT) → CFO → CEO

### asset_transfer — คำขอโอนย้าย
`docNo` (`TRF-ปี-ลำดับ`), `assetId`, `requestedById`, `effectiveDate`, ข้อมูลต้นทาง (`from*` snapshot ตอนขอ)
และปลายทาง (`to*`: แผนก, ศูนย์ต้นทุน, ที่ตั้ง, ผู้ดูแล), `reason`, `status` (DocStatus), `currentStep`, `completedAt`
ข้อมูลในทะเบียนจะเปลี่ยนเมื่ออนุมัติขั้นสุดท้ายเท่านั้น

### asset_disposal — คำขอจำหน่าย/ตัดบัญชี
`docNo` (`DSP-ปี-ลำดับ`), `disposalType` (`SALE`/`WRITE_OFF`/`DONATION`/`SCRAP`), `disposalDate`,
snapshot มูลค่า: `cost`, `accumDep`, `bookValue` (มูลค่าตามบัญชี), `saleAmount`, `gainLoss` (= saleAmount − bookValue),
`buyer`, `reason`, `status`, `currentStep` ผู้อนุมัติแต่ละขั้นดูได้จาก `approval_history`

### asset_movement — สมุดความเคลื่อนไหว
บันทึกทุกการเปลี่ยนสถานะ/สังกัด/ที่ตั้ง: `movementType` (`CREATE`, `TRANSFER`, `STATUS_CHANGE`, `DISPOSAL`, `WRITE_OFF`, `COUNT_ADJUST`),
`refDocType`/`refDocNo`, `fromStatus`/`toStatus`, `from/to` Department, Location, CostCenter, Custodian, `amount`, `remark`, `createdById`
ใช้ย้อนดูได้ว่าสินทรัพย์อยู่ที่ใด สถานะอะไร ณ เวลาใด **แก้ไข/ลบไม่ได้**

### physical_count_header / physical_count_detail
- Header: `docNo` (`CNT-ปี-ลำดับ`), `roundName`, `fiscalYear`, `locationId`, `countDate`, `status` (`OPEN`/`CLOSED`/`CANCELLED`), `closedAt`
- Detail: `assetId`, `expected` (อยู่ในทะเบียนของที่ตั้งนี้ตอนเปิดรอบ), `bookLocationId`, `result`
  (`PENDING`/`FOUND`/`FOUND_DAMAGED`/`NOT_FOUND`/`WRONG_LOCATION`), `scannedAt`, `scannedById`, `position` (ตำแหน่ง/GPS), `remark`, `imageAttachmentId`
- unique (`headerId`,`assetId`) ทำให้สินทรัพย์หนึ่งรายการไม่ถูกนับซ้ำในรอบเดียวกัน

### approval_history
`docType`, `docId`, `docNo`, `stepNo` (0 = ผู้ร้องขอ), `stepName`, `action` (`SUBMIT`/`APPROVE`/`REJECT`/`CANCEL`), `comment`, `actorId`, `actedAt` — **append-only**

### attachment
`entityType` (`ASSET`/`TRANSFER`/`DISPOSAL`/`COUNT`/`COUNT_DETAIL`), `entityId`, `fileName` (ชื่อเดิม), `storedName` (UUID บนดิสก์),
`mimeType`, `sizeBytes`, `sha256` (ใช้ตรวจความถูกต้องของไฟล์), `uploadedById`, `isDeleted` (soft delete, ไฟล์จริงยังอยู่)

### audit_log
`occurredAt`, `userId`, `action` (เช่น `CREATE`, `UPDATE`, `APPROVE_STEP`, `APPROVE_FINAL`, `REJECT`, `LOGIN`, `LOGIN_FAILED`, `EXPORT`),
`entityType`, `entityId`, `summary`, `before`/`after` (JSONB เก็บเฉพาะฟิลด์ที่เปลี่ยน), `ipAddress` — **append-only**

### doc_sequence / system_setting
- `doc_sequence(key, lastNo)` เช่น `TRF-2026` ใช้ `INSERT … ON CONFLICT DO UPDATE … RETURNING` จึงไม่ออกเลขซ้ำแม้ทำรายการพร้อมกัน
- `system_setting(key, value)` ค่าตั้งค่าทั่วไป

## 1.4 กฎความถูกต้องของข้อมูลที่บังคับในฐานข้อมูล

| กฎ | วิธีบังคับ |
|---|---|
| เลขที่สินทรัพย์ / ครุภัณฑ์ / เลขเอกสาร ไม่ซ้ำ | UNIQUE index |
| ซีเรียลไม่ซ้ำภายในบริษัท | UNIQUE (`companyId`,`serialNo`) |
| ราคาทุน ≥ 0, 0 ≤ ซาก ≤ ราคาทุน, อายุ > 0, ราคาขาย ≥ 0 | CHECK constraint |
| 1 สินทรัพย์มีคำขอโอน/จำหน่ายที่ค้างอนุมัติได้ไม่เกิน 1 รายการ | Partial UNIQUE index `WHERE status='PENDING'` |
| Audit log, ประวัติอนุมัติ, ความเคลื่อนไหว แก้ไข/ลบไม่ได้ | Trigger `fams_block_modification()` |
| ข้อมูลอ้างอิงต้องมีอยู่จริง | Foreign keys (ไม่มี cascade delete บนข้อมูลธุรกิจ) |

ในชั้นแอปพลิเคชันมีกลไกเพิ่มเติม: ทุกธุรกรรมทำใน DB transaction เดียว, ใช้ conditional update (`WHERE status = … AND version = …`)
ป้องกันการอนุมัติซ้ำหรือทำรายการซ้อนพร้อมกัน, และใช้ optimistic locking (`version`) ตอนแก้ไขสินทรัพย์

## 1.5 วงจรสถานะสินทรัพย์

```mermaid
stateDiagram-v2
  [*] --> DRAFT: บันทึกใหม่
  DRAFT --> ACTIVE: อนุมัติครบ
  DRAFT --> REJECTED: ไม่อนุมัติ
  REJECTED --> DRAFT: แก้ไขแล้วส่งใหม่
  ACTIVE --> IN_TRANSFER: ขอโอนย้าย
  IN_TRANSFER --> ACTIVE: อนุมัติครบ (อัปเดตสังกัด) / ไม่อนุมัติ / ยกเลิก
  ACTIVE --> UNDER_REPAIR: ส่งซ่อม
  UNDER_REPAIR --> ACTIVE: ซ่อมเสร็จ
  ACTIVE --> LOST: แจ้งสูญหาย / ไม่พบจากการนับ
  LOST --> ACTIVE: พบจากการนับ
  ACTIVE --> PENDING_DISPOSAL: ขอจำหน่าย
  UNDER_REPAIR --> PENDING_DISPOSAL
  LOST --> PENDING_DISPOSAL
  PENDING_DISPOSAL --> DISPOSED: อนุมัติครบ (ขาย/บริจาค/ทำลาย)
  PENDING_DISPOSAL --> WRITTEN_OFF: อนุมัติครบ (ตัดบัญชี)
  PENDING_DISPOSAL --> ACTIVE: ไม่อนุมัติ/ยกเลิก (คืนสถานะเดิม)
```
