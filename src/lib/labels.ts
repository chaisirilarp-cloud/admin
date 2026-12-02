import type { AssetStatus, CountResult, DisposalType, DocStatus, DocType, MovementType, ApprovalAction, ApproverScope, CountStatus } from '@prisma/client';

export const ASSET_STATUS: Record<AssetStatus, { label: string; color: string }> = {
  DRAFT: { label: 'รออนุมัติสร้าง', color: 'bg-amber-100 text-amber-800' },
  ACTIVE: { label: 'ใช้งาน', color: 'bg-emerald-100 text-emerald-800' },
  IN_TRANSFER: { label: 'ระหว่างโอนย้าย', color: 'bg-sky-100 text-sky-800' },
  PENDING_DISPOSAL: { label: 'รอจำหน่าย/ตัดบัญชี', color: 'bg-orange-100 text-orange-800' },
  UNDER_REPAIR: { label: 'ซ่อมแซม', color: 'bg-violet-100 text-violet-800' },
  LOST: { label: 'สูญหาย', color: 'bg-rose-100 text-rose-800' },
  DISPOSED: { label: 'จำหน่ายแล้ว', color: 'bg-slate-200 text-slate-700' },
  WRITTEN_OFF: { label: 'ตัดบัญชีแล้ว', color: 'bg-slate-200 text-slate-700' },
  REJECTED: { label: 'ไม่อนุมัติ', color: 'bg-red-100 text-red-700' },
};

export const DOC_STATUS: Record<DocStatus, { label: string; color: string }> = {
  PENDING: { label: 'รออนุมัติ', color: 'bg-amber-100 text-amber-800' },
  APPROVED: { label: 'อนุมัติแล้ว', color: 'bg-emerald-100 text-emerald-800' },
  REJECTED: { label: 'ไม่อนุมัติ', color: 'bg-red-100 text-red-700' },
  CANCELLED: { label: 'ยกเลิก', color: 'bg-slate-200 text-slate-700' },
};

export const DOC_TYPE: Record<DocType, string> = {
  ASSET_CREATE: 'สร้างสินทรัพย์',
  ASSET_TRANSFER: 'โอนย้ายสินทรัพย์',
  ASSET_DISPOSAL: 'จำหน่าย/ตัดบัญชี',
};

export const DISPOSAL_TYPE: Record<DisposalType, string> = {
  SALE: 'จำหน่าย (ขาย)',
  WRITE_OFF: 'ตัดบัญชี',
  DONATION: 'บริจาค',
  SCRAP: 'ทำลาย/ขายซาก',
};

export const MOVEMENT_TYPE: Record<MovementType, string> = {
  CREATE: 'ขึ้นทะเบียน',
  TRANSFER: 'โอนย้าย',
  STATUS_CHANGE: 'เปลี่ยนสถานะ',
  DISPOSAL: 'จำหน่าย',
  WRITE_OFF: 'ตัดบัญชี',
  COUNT_ADJUST: 'ปรับจากการนับ',
};

export const COUNT_RESULT: Record<CountResult, { label: string; color: string }> = {
  PENDING: { label: 'ยังไม่นับ', color: 'bg-slate-100 text-slate-700' },
  FOUND: { label: 'พบ', color: 'bg-emerald-100 text-emerald-800' },
  FOUND_DAMAGED: { label: 'พบ-ชำรุด', color: 'bg-orange-100 text-orange-800' },
  NOT_FOUND: { label: 'ไม่พบ', color: 'bg-rose-100 text-rose-800' },
  WRONG_LOCATION: { label: 'พบผิดที่ตั้ง', color: 'bg-sky-100 text-sky-800' },
};

export const COUNT_STATUS: Record<CountStatus, { label: string; color: string }> = {
  OPEN: { label: 'กำลังนับ', color: 'bg-sky-100 text-sky-800' },
  CLOSED: { label: 'ปิดรอบแล้ว', color: 'bg-emerald-100 text-emerald-800' },
  CANCELLED: { label: 'ยกเลิก', color: 'bg-slate-200 text-slate-700' },
};

export const APPROVAL_ACTION: Record<ApprovalAction, string> = {
  SUBMIT: 'ส่งคำขอ',
  APPROVE: 'อนุมัติ',
  REJECT: 'ไม่อนุมัติ',
  CANCEL: 'ยกเลิก',
};

export const APPROVER_SCOPE: Record<ApproverScope, string> = {
  ANY: 'ผู้มีบทบาทนี้ทุกคน',
  DEST_DEPARTMENT: 'เฉพาะแผนกปลายทาง',
  ASSET_DEPARTMENT: 'เฉพาะแผนกเจ้าของสินทรัพย์',
};
