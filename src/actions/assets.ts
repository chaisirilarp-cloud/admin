'use server';
import { requireActor } from '@/server/session';
import { runAction, formObject, fileOf, str, withFlash, type ActionState } from '@/server/action';
import { createAsset, updateAsset, changeAssetStatus, resubmitAsset } from '@/server/services/assets';
import { filesFrom } from '@/server/attachments';
import type { AssetStatus } from '@prisma/client';

export async function createAssetAction(_: ActionState, fd: FormData) {
  return runAction(async () => {
    const a = await requireActor('asset.create');
    const asset = await createAsset(a, formObject(fd), filesFrom(fd), fileOf(fd, 'image'));
    return `/assets/${asset.id}?created=1`;
  });
}

export async function updateAssetAction(_: ActionState, fd: FormData) {
  return runAction(async () => {
    const a = await requireActor();
    const id = Number(str(fd, 'id'));
    await updateAsset(a, id, formObject(fd), Number(str(fd, 'version')), fileOf(fd, 'image'));
    return `/assets/${id}`;
  });
}

export async function changeStatusAction(_: ActionState, fd: FormData) {
  return runAction(async () => {
    const a = await requireActor('asset.status');
    await changeAssetStatus(a, Number(str(fd, 'id')), str(fd, 'toStatus') as AssetStatus, str(fd, 'remark'));
    return { ok: 'เปลี่ยนสถานะเรียบร้อย' };
  });
}

export async function resubmitAssetAction(_: ActionState, fd: FormData) {
  return runAction(async () => {
    const a = await requireActor();
    await resubmitAsset(a, Number(str(fd, 'id')));
    return withFlash(`/assets/${str(fd, 'id')}`, 'ส่งคำขออนุมัติใหม่แล้ว');
  });
}
