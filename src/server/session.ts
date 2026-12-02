import 'server-only';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { SESSION_COOKIE, verifySession } from '@/lib/token';
import type { PermissionCode } from '@/lib/permissions';
import { ForbiddenError } from '@/lib/errors';
import type { Actor } from './actor';

/** โหลดผู้ใช้ปัจจุบันจาก cookie (cache ต่อ request) — ตรวจสถานะ active และสิทธิ์ล่าสุดทุกครั้ง */
export const getActor = cache(async (): Promise<Actor | null> => {
  const uid = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!uid) return null;
  const u = await prisma.user.findUnique({ where: { id: uid }, include: { role: { include: { permissions: { include: { permission: true } } } } } });
  if (!u || !u.isActive) return null;
  const h = await headers();
  return {
    id: u.id, username: u.username, fullName: u.fullName, roleId: u.roleId, roleCode: u.role.code, roleName: u.role.name,
    departmentId: u.departmentId, permissions: u.role.permissions.map((p) => p.permission.code as PermissionCode),
    ip: h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? h.get('x-real-ip') ?? null,
  };
});

/** ใช้ในหน้า (page) — ไม่ล็อกอินให้ไปหน้า login, ไม่มีสิทธิ์ให้แสดงหน้า 403 */
export async function requirePage(...perms: PermissionCode[]): Promise<Actor> {
  const a = await getActor();
  if (!a) redirect('/login');
  if (perms.some((p) => !a.permissions.includes(p))) redirect('/forbidden');
  return a;
}

/** ใช้ใน server action / route handler */
export async function requireActor(...perms: PermissionCode[]): Promise<Actor> {
  const a = await getActor();
  if (!a) throw new ForbiddenError('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่');
  if (perms.some((p) => !a.permissions.includes(p))) throw new ForbiddenError();
  return a;
}
