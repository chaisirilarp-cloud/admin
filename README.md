# FAMS — ระบบจัดการสินทรัพย์ถาวร (Phase 1)

เว็บแอปพลิเคชันสำหรับจัดการสินทรัพย์ถาวรขององค์กร: ลงทะเบียน โอนย้าย จำหน่าย/ตัดบัญชี นับสินทรัพย์และกระทบยอด
พร้อมระบบสิทธิ์ผู้ใช้ ลำดับการอนุมัติหลายขั้น เอกสารแนบ และ Audit Log ที่แก้ไขย้อนหลังไม่ได้

**สแต็ก:** Next.js 15 (App Router, Server Actions) · React 19 · TypeScript · PostgreSQL 16 · Prisma 6 · Tailwind CSS

## เริ่มต้นอย่างรวดเร็ว

```bash
cp .env.example .env        # แก้ DATABASE_URL และ AUTH_SECRET
npm install
npx prisma migrate deploy   # สร้างตาราง + integrity guards
npm run db:seed             # ข้อมูลตั้งต้น + ผู้ใช้ตัวอย่าง
npm run build && npm start  # http://localhost:3000
```

ผู้ใช้ตัวอย่าง (รหัสผ่าน `P@ssw0rd123` — **เปลี่ยนทันทีก่อนใช้งานจริง**):

| ชื่อผู้ใช้ | บทบาท | ใช้ทดสอบ |
|---|---|---|
| `admin` | ผู้ดูแลระบบ | จัดการผู้ใช้ สิทธิ์ ตั้งค่า |
| `asset1`, `asset2` | ทีมสินทรัพย์ | อนุมัติขั้นต้น, นับสินทรัพย์, ข้อมูลพื้นฐาน |
| `finmgr` | ผู้จัดการฝ่ายการเงิน | อนุมัติการสร้างสินทรัพย์ |
| `mgr.it`, `mgr.hr`, `mgr.prd` | ผู้จัดการแผนก | อนุมัติรับโอน / จำหน่ายของแผนกตน |
| `cfo`, `ceo` | CFO / CEO | อนุมัติจำหน่าย/ตัดบัญชี |
| `user.it`, `user.hr` | ผู้ใช้ทั่วไป | ผู้ร้องขอ |
| `auditor` | ผู้ตรวจสอบ | อ่านอย่างเดียว + Audit Log |

## เอกสาร

| เอกสาร | เนื้อหา |
|---|---|
| [docs/01-DATABASE.md](docs/01-DATABASE.md) | โครงสร้างฐานข้อมูล ER diagram และคำอธิบายทุกตาราง |
| [docs/02-INSTALL.md](docs/02-INSTALL.md) | การติดตั้ง การตั้งค่า การ deploy และการสำรองข้อมูล |
| [docs/03-USER-GUIDE.md](docs/03-USER-GUIDE.md) | คู่มือผู้ใช้เบื้องต้น แยกตามหน้าจอและบทบาท |
| [docs/04-DEVELOPER-GUIDE.md](docs/04-DEVELOPER-GUIDE.md) | สถาปัตยกรรม แนวทางพัฒนาต่อ และแผน Phase 2 (AuC / IA-WIP) |
| [docs/05-RUN-AND-TEST.md](docs/05-RUN-AND-TEST.md) | **คู่มือรันและทดสอบทีละขั้นตอน** สำหรับผู้เริ่มต้น พร้อมรายการทดสอบและวิธีแก้ปัญหา |

## การทดสอบ

```bash
npm test                                   # Integration tests 15 กรณี (สร้างฐานข้อมูล <db>_test แยกให้อัตโนมัติ)
npm run typecheck                          # ตรวจ TypeScript
BASE_URL=http://localhost:3000 node scripts/e2e-smoke.mjs   # E2E ผ่านเบราว์เซอร์จริง (ต้องมี Playwright)
```

ชุดทดสอบครอบคลุมเกณฑ์ตรวจรับทั้งหมด: ลงทะเบียน, ลำดับอนุมัติ, โอนย้ายอัปเดตแผนก/ที่ตั้ง, สถานะเปลี่ยนตามธุรกรรม,
กำไร/ขาดทุนจากการจำหน่าย, การนับและกระทบยอด, Audit Log แก้ไขไม่ได้, เลขเอกสารไม่ซ้ำ และการทำรายการพร้อมกัน

## โครงสร้างโปรเจกต์

```
prisma/
  schema.prisma              โครงสร้างฐานข้อมูล
  migrations/                SQL migrations (รวม check constraints + append-only triggers)
  seed.ts                    ข้อมูลตั้งต้น
src/
  app/(app)/...              หน้าจอทั้งหมด (แยกตามโมดูล)
  app/api/                   ดาวน์โหลดไฟล์แนบ, ส่งออก CSV, health check
  actions/                   Server Actions (รับ FormData → เรียก service)
  server/services/           Business logic แยกตามโมดูล (ทดสอบได้โดยไม่ต้องมีเว็บ)
  server/approval.ts         Approval engine
  server/audit.ts            Audit log
  components/                UI components
  lib/                       ค่าเสื่อมราคา, สิทธิ์, label, format
tests/                       Integration tests
scripts/                     test-db.sh, e2e-smoke.mjs
docs/                        เอกสารประกอบ
```
