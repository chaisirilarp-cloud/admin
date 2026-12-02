import bcrypt from 'bcryptjs';
import { z } from 'zod';
import type { ApproverScope, DocType } from '@prisma/client';
import { prisma } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { ALL_PERMISSIONS, type PermissionCode } from '@/lib/permissions';
import { type Actor, assertCan } from '../actor';
import { writeAudit, diff } from '../audit';

const optId = z.preprocess((v) => (v === '' || v == null ? null : v), z.coerce.number().int().positive().nullable());
const password = z.string().min(8, 'รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร').max(100);

const userSchema = z.object({
  username: z.string().trim().min(3).max(50).regex(/^[a-zA-Z0-9._-]+$/, 'ชื่อผู้ใช้ใช้ได้เฉพาะ a-z 0-9 . _ -'),
  fullName: z.string().trim().min(1, 'กรุณากรอกชื่อ-นามสกุล').max(200),
  email: z.preprocess((v) => (v === '' ? null : v), z.string().email('อีเมลไม่ถูกต้อง').nullable().optional()),
  roleId: z.coerce.number().int().positive(),
  departmentId: optId,
});

const safe = (u: Record<string, unknown>) => {
  const { passwordHash: _p, ...rest } = u;
  return rest;
};

export async function createUser(actor: Actor, raw: Record<string, unknown>) {
  assertCan(actor, 'user.manage');
  const d = userSchema.parse(raw);
  const pw = password.parse(raw.password);
  return prisma.$transaction(async (tx) => {
    if (await tx.user.findUnique({ where: { username: d.username } })) throw new AppError(`ชื่อผู้ใช้ ${d.username} มีอยู่แล้ว`);
    const u = await tx.user.create({ data: { ...d, email: d.email ?? null, passwordHash: await bcrypt.hash(pw, 10) } });
    await writeAudit(tx, actor, { action: 'CREATE', entityType: 'User', entityId: u.id, summary: `เพิ่มผู้ใช้ ${u.username}`, after: safe(u) });
    return u;
  });
}

export async function updateUser(actor: Actor, id: number, raw: Record<string, unknown>) {
  assertCan(actor, 'user.manage');
  const d = userSchema.omit({ username: true }).parse(raw);
  const isActive = raw.isActive === 'on' || raw.isActive === true;
  if (id === actor.id && !isActive) throw new AppError('ไม่สามารถปิดใช้งานบัญชีของตนเองได้');
  return prisma.$transaction(async (tx) => {
    const before = await tx.user.findUnique({ where: { id } });
    if (!before) throw new AppError('ไม่พบผู้ใช้');
    const after = await tx.user.update({ where: { id }, data: { ...d, email: d.email ?? null, isActive } });
    const ch = diff(safe(before), safe(after));
    await writeAudit(tx, actor, { action: 'UPDATE', entityType: 'User', entityId: id, summary: `แก้ไขผู้ใช้ ${before.username}: ${ch.changed.join(', ')}`, before: ch.before, after: ch.after });
  });
}

export async function resetPassword(actor: Actor, id: number, newPassword: string) {
  assertCan(actor, 'user.manage');
  const pw = password.parse(newPassword);
  await prisma.$transaction(async (tx) => {
    const u = await tx.user.update({ where: { id }, data: { passwordHash: await bcrypt.hash(pw, 10) } });
    await writeAudit(tx, actor, { action: 'RESET_PASSWORD', entityType: 'User', entityId: id, summary: `รีเซ็ตรหัสผ่านของ ${u.username}` });
  });
}

export async function changeOwnPassword(actor: Actor, current: string, next: string, confirm: string) {
  const pw = password.parse(next);
  if (pw !== confirm) throw new AppError('ยืนยันรหัสผ่านใหม่ไม่ตรงกัน');
  const u = await prisma.user.findUniqueOrThrow({ where: { id: actor.id } });
  if (!(await bcrypt.compare(current, u.passwordHash))) throw new AppError('รหัสผ่านปัจจุบันไม่ถูกต้อง');
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: actor.id }, data: { passwordHash: await bcrypt.hash(pw, 10) } });
    await writeAudit(tx, actor, { action: 'CHANGE_PASSWORD', entityType: 'User', entityId: actor.id, summary: 'เปลี่ยนรหัสผ่านของตนเอง' });
  });
}

export async function authenticate(username: string, pw: string, ip?: string | null) {
  const u = await prisma.user.findUnique({ where: { username: username.trim() } });
  const ok = !!u && u.isActive && (await bcrypt.compare(pw, u.passwordHash));
  await prisma.auditLog.create({
    data: { userId: u?.id ?? null, action: ok ? 'LOGIN' : 'LOGIN_FAILED', entityType: 'Session', entityId: u ? String(u.id) : null, summary: `${ok ? 'เข้าสู่ระบบ' : 'เข้าสู่ระบบไม่สำเร็จ'}: ${username}`.slice(0, 500), ipAddress: ip ?? null },
  });
  if (!ok) return null;
  await prisma.user.update({ where: { id: u.id }, data: { lastLoginAt: new Date() } });
  return u;
}

// ------------------------------------------------------------------
// Roles & permissions
// ------------------------------------------------------------------

export async function saveRole(actor: Actor, id: number | null, raw: Record<string, unknown>, perms: string[]) {
  assertCan(actor, 'user.manage');
  const d = z.object({ code: z.string().trim().min(2).max(30).regex(/^[A-Z0-9_]+$/i), name: z.string().trim().min(1).max(100), description: z.string().max(500).optional() }).parse(raw);
  const valid = perms.filter((p): p is PermissionCode => (ALL_PERMISSIONS as string[]).includes(p));
  return prisma.$transaction(async (tx) => {
    const permRows = await tx.permission.findMany({ where: { code: { in: valid } } });
    let roleId = id;
    let beforePerms: string[] = [];
    if (id) {
      const r = await tx.role.findUnique({ where: { id }, include: { permissions: { include: { permission: true } } } });
      if (!r) throw new AppError('ไม่พบบทบาท');
      if (r.code === 'ADMIN' && !valid.includes('user.manage')) throw new AppError('บทบาท ADMIN ต้องมีสิทธิ์จัดการผู้ใช้เสมอ');
      beforePerms = r.permissions.map((p) => p.permission.code);
      await tx.role.update({ where: { id }, data: { name: d.name, description: d.description ?? null, ...(r.isSystem ? {} : { code: d.code.toUpperCase() }) } });
      await tx.rolePermission.deleteMany({ where: { roleId: id } });
    } else {
      const r = await tx.role.create({ data: { code: d.code.toUpperCase(), name: d.name, description: d.description ?? null } });
      roleId = r.id;
    }
    await tx.rolePermission.createMany({ data: permRows.map((p) => ({ roleId: roleId!, permissionId: p.id })) });
    await writeAudit(tx, actor, { action: id ? 'UPDATE' : 'CREATE', entityType: 'Role', entityId: roleId, summary: `${id ? 'แก้ไข' : 'เพิ่ม'}บทบาท ${d.code}`, before: id ? { permissions: beforePerms } : undefined, after: { ...d, permissions: valid } });
  });
}

// ------------------------------------------------------------------
// Approval matrix
// ------------------------------------------------------------------

export async function saveMatrixStep(actor: Actor, id: number | null, raw: Record<string, unknown>) {
  assertCan(actor, 'settings.manage');
  const d = z.object({
    docType: z.enum(['ASSET_CREATE', 'ASSET_TRANSFER', 'ASSET_DISPOSAL']),
    stepNo: z.coerce.number().int().min(1).max(20),
    stepName: z.string().trim().min(1).max(100),
    roleId: z.coerce.number().int().positive(),
    scope: z.enum(['ANY', 'DEST_DEPARTMENT', 'ASSET_DEPARTMENT']),
    minAmount: z.preprocess((v) => (v === '' || v == null ? null : v), z.coerce.number().min(0).nullable()),
    isActive: z.preprocess((v) => v === 'on' || v === true, z.boolean()),
  }).parse(raw);
  return prisma.$transaction(async (tx) => {
    // ห้ามเปลี่ยนลำดับขั้นขณะมีเอกสารค้างอนุมัติ เพื่อไม่ให้เอกสารเดิมหลุดขั้น
    const pending =
      d.docType === 'ASSET_CREATE' ? await tx.asset.count({ where: { createStatus: 'PENDING', status: 'DRAFT' } })
      : d.docType === 'ASSET_TRANSFER' ? await tx.assetTransfer.count({ where: { status: 'PENDING' } })
      : await tx.assetDisposal.count({ where: { status: 'PENDING' } });
    if (pending > 0) throw new AppError(`มีเอกสารประเภทนี้ค้างอนุมัติ ${pending} รายการ กรุณาดำเนินการให้เสร็จก่อนปรับลำดับอนุมัติ`);
    const data = { ...d, docType: d.docType as DocType, scope: d.scope as ApproverScope };
    const before = id ? await tx.approvalMatrix.findUnique({ where: { id } }) : null;
    const row = id ? await tx.approvalMatrix.update({ where: { id }, data }) : await tx.approvalMatrix.create({ data });
    await writeAudit(tx, actor, { action: id ? 'UPDATE' : 'CREATE', entityType: 'ApprovalMatrix', entityId: row.id, summary: `${id ? 'แก้ไข' : 'เพิ่ม'}ขั้นอนุมัติ ${d.docType} #${d.stepNo}`, before, after: row });
  });
}

export async function saveSetting(actor: Actor, key: string, value: string) {
  assertCan(actor, 'settings.manage');
  await prisma.$transaction(async (tx) => {
    const before = await tx.systemSetting.findUnique({ where: { key } });
    await tx.systemSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
    await writeAudit(tx, actor, { action: 'UPDATE', entityType: 'SystemSetting', entityId: key, summary: `ตั้งค่า ${key}`, before: before ? { value: before.value } : undefined, after: { value } });
  });
}

export async function getSettings() {
  const rows = await prisma.systemSetting.findMany();
  return Object.fromEntries(rows.map((r) => [r.key, r.value])) as Record<string, string>;
}
