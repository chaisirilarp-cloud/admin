import type { PermissionCode } from '@/lib/permissions';
import { ForbiddenError } from '@/lib/errors';

/** ผู้ใช้ที่กำลังทำรายการ (โหลดจากฐานข้อมูลทุก request เพื่อให้สิทธิ์เป็นปัจจุบัน) */
export type Actor = {
  id: number;
  username: string;
  fullName: string;
  roleId: number;
  roleCode: string;
  roleName: string;
  departmentId: number | null;
  permissions: PermissionCode[];
  ip?: string | null;
};

export function can(actor: Actor, perm: PermissionCode) {
  return actor.permissions.includes(perm);
}

export function assertCan(actor: Actor, ...perms: PermissionCode[]) {
  for (const p of perms) if (!can(actor, p)) throw new ForbiddenError();
}
