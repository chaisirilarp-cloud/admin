# 2. การติดตั้งและเริ่มใช้งาน

## 2.1 ความต้องการของระบบ

| รายการ | เวอร์ชันที่ทดสอบแล้ว |
|---|---|
| Node.js | 20 LTS ขึ้นไป (ทดสอบบน 22) |
| PostgreSQL | 14 ขึ้นไป (ทดสอบบน 16) |
| พื้นที่ดิสก์ | สำหรับไฟล์แนบ (ค่าเริ่มต้นสูงสุด 20 MB ต่อไฟล์) |

## 2.2 ติดตั้งสำหรับพัฒนา/ทดลอง

```bash
# 1) เตรียมฐานข้อมูล
createdb fams                       # หรือ: psql -c "CREATE DATABASE fams"

# 2) ตั้งค่า
cp .env.example .env
```

แก้ไข `.env`:

| ตัวแปร | ความหมาย | ตัวอย่าง |
|---|---|---|
| `DATABASE_URL` | การเชื่อมต่อ PostgreSQL | `postgresql://fams:รหัส@localhost:5432/fams?schema=public` |
| `AUTH_SECRET` | คีย์ลงนาม session (≥ 32 ตัวอักษร, สุ่มใหม่) | `openssl rand -base64 48` |
| `UPLOAD_DIR` | โฟลเดอร์เก็บไฟล์แนบ | `./uploads` หรือ `/var/lib/fams/uploads` |
| `MAX_UPLOAD_MB` | ขนาดไฟล์แนบสูงสุดต่อไฟล์ | `20` |
| `COOKIE_SECURE` | ตั้ง `true` เมื่อให้บริการผ่าน HTTPS | `true` |

```bash
# 3) ติดตั้งแพ็กเกจและสร้างตาราง
npm install
npx prisma migrate deploy
npm run db:seed          # ข้อมูลตัวอย่าง + ผู้ใช้ทดสอบ (ข้ามอัตโนมัติถ้าเคย seed แล้ว)

# 4) รัน
npm run dev              # โหมดพัฒนา http://localhost:3000
```

## 2.3 ติดตั้งสำหรับใช้งานจริง (Production)

```bash
npm ci
npx prisma migrate deploy
npm run db:seed          # ครั้งแรกเท่านั้น
npm run build
npm start                # พอร์ต 3000
```

ข้อแนะนำ:

1. **วาง reverse proxy** (Nginx/Caddy) ด้านหน้า ให้บริการผ่าน HTTPS และตั้ง `COOKIE_SECURE=true`
   ตั้ง `client_max_body_size` ให้ ≥ `MAX_UPLOAD_MB` และส่งต่อ header `X-Forwarded-For` เพื่อให้ Audit Log บันทึก IP ถูกต้อง
2. **รันแบบ service** ด้วย systemd หรือ PM2 (`pm2 start npm --name fams -- start`) หรือหลาย instance หลัง load balancer ได้
   เพราะ session เป็น JWT แบบ stateless และการป้องกันการทำรายการซ้อนอยู่ในฐานข้อมูล
   ถ้ามีหลาย instance ต้องให้ `UPLOAD_DIR` เป็นที่เก็บร่วม (NFS/EFS) หรือเปลี่ยนเป็น object storage (ดูคู่มือนักพัฒนา)
3. **ผู้ใช้ฐานข้อมูล**: ให้แอปใช้ role ที่ไม่ใช่ superuser มีสิทธิ์ DML บน schema `public` (ส่วน migration ใช้ role ที่มีสิทธิ์ DDL)
4. **หลัง seed ครั้งแรก**: เข้าระบบด้วย `admin` แล้วเปลี่ยนรหัสผ่านทุกบัญชีตัวอย่าง หรือปิดใช้งานบัญชีที่ไม่ใช้
   จากนั้นแก้ไข/เพิ่มข้อมูลพื้นฐานให้ตรงกับองค์กร (บริษัท แผนก ศูนย์ต้นทุน ที่ตั้ง ประเภทสินทรัพย์)
5. **ตรวจสุขภาพระบบ**: `GET /api/health` ตอบ `{"status":"ok"}` เมื่อแอปและฐานข้อมูลพร้อม

### ตัวอย่าง systemd unit

```ini
[Unit]
Description=FAMS
After=network.target postgresql.service

[Service]
WorkingDirectory=/opt/fams
EnvironmentFile=/opt/fams/.env
ExecStart=/usr/bin/npm start
Restart=always
User=fams

[Install]
WantedBy=multi-user.target
```

## 2.4 การสำรองและกู้คืนข้อมูล

ต้องสำรอง **ทั้งฐานข้อมูลและโฟลเดอร์ไฟล์แนบ** เพราะไฟล์จริงเก็บแยกจากฐานข้อมูล

```bash
# สำรอง (แนะนำทุกวัน + เก็บย้อนหลัง)
pg_dump -Fc "$DATABASE_URL" > fams-$(date +%F).dump
tar czf fams-uploads-$(date +%F).tgz -C "$UPLOAD_DIR" .

# กู้คืน (ลงฐานข้อมูลว่าง)
pg_restore --no-owner -d "$DATABASE_URL" fams-YYYY-MM-DD.dump
tar xzf fams-uploads-YYYY-MM-DD.tgz -C "$UPLOAD_DIR"
```

ไฟล์แนบแต่ละไฟล์มีค่า `sha256` ในตาราง `attachment` ใช้ตรวจสอบความถูกต้องหลังกู้คืนได้
สำหรับระบบที่ต้องการ RPO ต่ำ ให้เปิด WAL archiving / Point-in-Time Recovery ของ PostgreSQL

## 2.5 การอัปเกรดเวอร์ชัน

```bash
git pull           # หรือคัดลอกโค้ดใหม่
npm ci
npx prisma migrate deploy   # ใช้ migration ใหม่ (ไม่ลบข้อมูล)
npm run build && <restart service>
```

## 2.6 การทดสอบหลังติดตั้ง

```bash
npm test     # สร้างฐานข้อมูล <ชื่อ db>_test แยก แล้วรัน integration tests (ไม่แตะฐานข้อมูลหลัก)
```

ต้องใช้ผู้ใช้ PostgreSQL ที่สร้าง/ลบฐานข้อมูลได้ สคริปต์จะปฏิเสธการทำงานถ้าชื่อฐานข้อมูลทดสอบไม่ลงท้ายด้วย `_test`

## 2.7 ปัญหาที่พบบ่อย

| อาการ | สาเหตุ / วิธีแก้ |
|---|---|
| `AUTH_SECRET must be set` | ยังไม่ได้ตั้งค่าใน `.env` หรือสั้นกว่า 32 ตัวอักษร |
| เข้าสู่ระบบแล้วเด้งกลับหน้า login | ตั้ง `COOKIE_SECURE=true` แต่เปิดผ่าน HTTP |
| อัปโหลดไฟล์ไม่ได้ (413) | เพิ่ม `client_max_body_size` ที่ reverse proxy |
| “ไม่รองรับไฟล์ประเภท …” | ประเภทไฟล์ไม่อยู่ใน allow-list (`src/server/attachments.ts`) |
| `Table audit_log is append-only` | เป็นพฤติกรรมที่ออกแบบไว้ ไม่อนุญาตให้แก้ไข/ลบประวัติ |
