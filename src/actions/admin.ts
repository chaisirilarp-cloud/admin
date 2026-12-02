'use server';
import { requireActor } from '@/server/session';
import { runAction, formObject, str, type ActionState } from '@/server/action';
import { isMasterKey, saveMaster, toggleMaster } from '@/server/services/master';
import { createUser, updateUser, resetPassword, saveRole, saveMatrixStep, saveSetting } from '@/server/services/users';
import { AppError } from '@/lib/errors';

export async function saveMasterAction(_: ActionState, fd: FormData) {
  return runAction(async () => {
    const a = await requireActor('master.manage');
    const k = str(fd, 'entity');
    if (!isMasterKey(k)) throw new AppError('ประเภทข้อมูลไม่ถูกต้อง');
    const id = Number(str(fd, 'id')) || null;
    await saveMaster(a, k, id, formObject(fd));
    return id ? `/settings/master/${k}` : { ok: 'เพิ่มข้อมูลเรียบร้อย' };
  });
}

export async function toggleMasterAction(_: ActionState, fd: FormData) {
  return runAction(async () => {
    const a = await requireActor('master.manage');
    const k = str(fd, 'entity');
    if (!isMasterKey(k)) throw new AppError('ประเภทข้อมูลไม่ถูกต้อง');
    await toggleMaster(a, k, Number(str(fd, 'id')));
    return { ok: 'อัปเดตสถานะแล้ว' };
  });
}

export async function saveUserAction(_: ActionState, fd: FormData) {
  return runAction(async () => {
    const a = await requireActor('user.manage');
    const id = Number(str(fd, 'id'));
    if (id) await updateUser(a, id, formObject(fd));
    else await createUser(a, formObject(fd));
    return '/admin/users';
  });
}

export async function resetPasswordAction(_: ActionState, fd: FormData) {
  return runAction(async () => {
    const a = await requireActor('user.manage');
    await resetPassword(a, Number(str(fd, 'id')), str(fd, 'password'));
    return { ok: 'รีเซ็ตรหัสผ่านแล้ว' };
  });
}

export async function saveRoleAction(_: ActionState, fd: FormData) {
  return runAction(async () => {
    const a = await requireActor('user.manage');
    await saveRole(a, Number(str(fd, 'id')) || null, formObject(fd), fd.getAll('perm').map(String));
    return '/admin/roles';
  });
}

export async function saveMatrixAction(_: ActionState, fd: FormData) {
  return runAction(async () => {
    const a = await requireActor('settings.manage');
    await saveMatrixStep(a, Number(str(fd, 'id')) || null, formObject(fd));
    return { ok: 'บันทึกลำดับอนุมัติแล้ว' };
  });
}

export async function saveSettingsAction(_: ActionState, fd: FormData) {
  return runAction(async () => {
    const a = await requireActor('settings.manage');
    for (const [k, v] of Object.entries(formObject(fd))) if (k.includes('.')) await saveSetting(a, k, v);
    return { ok: 'บันทึกการตั้งค่าแล้ว' };
  });
}
