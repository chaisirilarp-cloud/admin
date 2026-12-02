'use server';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { authenticate, changeOwnPassword } from '@/server/services/users';
import { SESSION_COOKIE, sessionMaxAge, signSession } from '@/lib/token';
import { getActor, requireActor } from '@/server/session';
import { prisma } from '@/lib/db';
import { runAction, str, type ActionState } from '@/server/action';

export async function loginAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const h = await headers();
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
  const u = await authenticate(str(fd, 'username'), str(fd, 'password'), ip);
  if (!u) return { error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง หรือบัญชีถูกปิดใช้งาน' };
  (await cookies()).set(SESSION_COOKIE, await signSession(u.id), {
    httpOnly: true, sameSite: 'lax', secure: process.env.COOKIE_SECURE === 'true', path: '/', maxAge: sessionMaxAge,
  });
  const next = str(fd, 'next');
  redirect(next.startsWith('/') && !next.startsWith('//') ? next : '/');
}

export async function logoutAction() {
  const a = await getActor();
  if (a) await prisma.auditLog.create({ data: { userId: a.id, action: 'LOGOUT', entityType: 'Session', entityId: String(a.id), summary: `ออกจากระบบ: ${a.username}`, ipAddress: a.ip } });
  (await cookies()).delete(SESSION_COOKIE);
  redirect('/login');
}

export async function changePasswordAction(_: ActionState, fd: FormData) {
  return runAction(async () => {
    const a = await requireActor();
    await changeOwnPassword(a, str(fd, 'current'), str(fd, 'next'), str(fd, 'confirm'));
    return { ok: 'เปลี่ยนรหัสผ่านเรียบร้อย' };
  });
}
