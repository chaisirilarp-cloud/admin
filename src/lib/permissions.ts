/** รหัสสิทธิ์ทั้งหมดในระบบ (ต้องตรงกับตาราง permission) */
export const PERMISSIONS = {
  'asset.view': { name: 'ดูทะเบียนสินทรัพย์', module: 'สินทรัพย์' },
  'asset.create': { name: 'บันทึกสินทรัพย์ใหม่ (ส่งขออนุมัติ)', module: 'สินทรัพย์' },
  'asset.edit': { name: 'แก้ไขข้อมูลสินทรัพย์', module: 'สินทรัพย์' },
  'asset.status': { name: 'เปลี่ยนสถานะ (ซ่อมแซม/สูญหาย/ใช้งาน)', module: 'สินทรัพย์' },
  'transfer.view': { name: 'ดูรายการโอนย้าย', module: 'โอนย้าย' },
  'transfer.create': { name: 'สร้างคำขอโอนย้าย', module: 'โอนย้าย' },
  'disposal.view': { name: 'ดูรายการจำหน่าย/ตัดบัญชี', module: 'จำหน่าย' },
  'disposal.create': { name: 'สร้างคำขอจำหน่าย/ตัดบัญชี', module: 'จำหน่าย' },
  'approval.act': { name: 'อนุมัติ/ไม่อนุมัติเอกสาร', module: 'อนุมัติ' },
  'count.view': { name: 'ดูการนับสินทรัพย์', module: 'นับสินทรัพย์' },
  'count.scan': { name: 'บันทึกผลการนับ/สแกน', module: 'นับสินทรัพย์' },
  'count.manage': { name: 'เปิด/ปิดรอบการนับและกระทบยอด', module: 'นับสินทรัพย์' },
  'report.view': { name: 'ดูรายงาน', module: 'รายงาน' },
  'audit.view': { name: 'ดูประวัติการทำงาน (Audit Log)', module: 'ระบบ' },
  'user.manage': { name: 'จัดการผู้ใช้และสิทธิ์', module: 'ระบบ' },
  'master.manage': { name: 'จัดการข้อมูลพื้นฐาน', module: 'ระบบ' },
  'settings.manage': { name: 'ตั้งค่าระบบและลำดับอนุมัติ', module: 'ระบบ' },
  'attachment.upload': { name: 'อัปโหลดเอกสารแนบ', module: 'เอกสารแนบ' },
} as const;

export type PermissionCode = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as PermissionCode[];
