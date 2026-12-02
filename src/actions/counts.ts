'use server';
import type { CountResult } from '@prisma/client';
import { requireActor } from '@/server/session';
import { runAction, formObject, fileOf, str, withFlash, type ActionState } from '@/server/action';
import { createCount, scanAsset, setDetailResult, closeCount, cancelCount } from '@/server/services/counts';
import { filesFrom } from '@/server/attachments';
import { COUNT_RESULT } from '@/lib/labels';

export async function createCountAction(_: ActionState, fd: FormData) {
  return runAction(async () => {
    const a = await requireActor('count.manage');
    const h = await createCount(a, formObject(fd), filesFrom(fd));
    return `/counts/${h.id}`;
  });
}

export async function scanAction(_: ActionState, fd: FormData) {
  return runAction(async () => {
    const a = await requireActor('count.scan');
    const r = await scanAsset(a, Number(str(fd, 'headerId')), { code: str(fd, 'code'), result: str(fd, 'result') as CountResult, position: str(fd, 'position'), remark: str(fd, 'remark') }, fileOf(fd, 'image'));
    return { ok: `✓ ${r.asset.assetNo} ${r.asset.name} — ${COUNT_RESULT[r.detail.result].label}` };
  });
}

export async function setResultAction(_: ActionState, fd: FormData) {
  return runAction(async () => {
    const a = await requireActor('count.scan');
    await setDetailResult(a, Number(str(fd, 'detailId')), str(fd, 'result') as CountResult, str(fd, 'remark'));
    return { ok: 'บันทึกแล้ว' };
  });
}

export async function closeCountAction(_: ActionState, fd: FormData) {
  return runAction(async () => {
    const a = await requireActor('count.manage');
    const adj = await closeCount(a, Number(str(fd, 'headerId')), formObject(fd));
    return withFlash(`/counts/${str(fd, 'headerId')}`, `ปิดรอบการนับแล้ว ปรับปรุงทะเบียน ${adj.length} รายการ`);
  });
}

export async function cancelCountAction(_: ActionState, fd: FormData) {
  return runAction(async () => {
    const a = await requireActor('count.manage');
    await cancelCount(a, Number(str(fd, 'headerId')));
    return withFlash(`/counts/${str(fd, 'headerId')}`, 'ยกเลิกรอบการนับแล้ว');
  });
}
