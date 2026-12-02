'use server';
import type { DocType } from '@prisma/client';
import { requireActor } from '@/server/session';
import { runAction, formObject, str, withFlash, type ActionState } from '@/server/action';
import { createTransfer } from '@/server/services/transfers';
import { createDisposal } from '@/server/services/disposals';
import { act } from '@/server/services/approvals';
import { filesFrom, saveAttachments, ENTITY_TYPES, type EntityType } from '@/server/attachments';
import { prisma } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { can } from '@/server/actor';
import { writeAudit } from '@/server/audit';

export async function createTransferAction(_: ActionState, fd: FormData) {
  return runAction(async () => {
    const a = await requireActor('transfer.create');
    const t = await createTransfer(a, formObject(fd), filesFrom(fd));
    return `/transfers/${t.id}`;
  });
}

export async function createDisposalAction(_: ActionState, fd: FormData) {
  return runAction(async () => {
    const a = await requireActor('disposal.create');
    const d = await createDisposal(a, formObject(fd), filesFrom(fd));
    return `/disposals/${d.id}`;
  });
}

export async function approvalAction(_: ActionState, fd: FormData) {
  return runAction(async () => {
    const a = await requireActor();
    const action = str(fd, 'decision') as 'APPROVE' | 'REJECT' | 'CANCEL';
    if (!['APPROVE', 'REJECT', 'CANCEL'].includes(action)) throw new AppError('คำสั่งไม่ถูกต้อง');
    await act(a, str(fd, 'docType') as DocType, Number(str(fd, 'docId')), action, str(fd, 'comment'));
    const msg = action === 'APPROVE' ? 'อนุมัติเรียบร้อย' : action === 'REJECT' ? 'บันทึกการไม่อนุมัติแล้ว' : 'ยกเลิกเอกสารแล้ว';
    return withFlash(str(fd, 'returnTo') || '/approvals', msg);
  });
}

export async function uploadAttachmentAction(_: ActionState, fd: FormData) {
  return runAction(async () => {
    const a = await requireActor('attachment.upload');
    const entityType = str(fd, 'entityType') as EntityType;
    if (!ENTITY_TYPES.includes(entityType)) throw new AppError('ประเภทเอกสารไม่ถูกต้อง');
    const files = filesFrom(fd);
    if (!files.length) throw new AppError('กรุณาเลือกไฟล์');
    await prisma.$transaction((tx) => saveAttachments(tx, a, entityType, Number(str(fd, 'entityId')), files));
    return { ok: `อัปโหลด ${files.length} ไฟล์เรียบร้อย` };
  });
}

export async function deleteAttachmentAction(_: ActionState, fd: FormData) {
  return runAction(async () => {
    const a = await requireActor('attachment.upload');
    const id = Number(str(fd, 'id'));
    await prisma.$transaction(async (tx) => {
      const att = await tx.attachment.findUnique({ where: { id } });
      if (!att || att.isDeleted) throw new AppError('ไม่พบไฟล์');
      if (att.uploadedById !== a.id && !can(a, 'asset.edit')) throw new AppError('ลบได้เฉพาะผู้อัปโหลดหรือทีมสินทรัพย์');
      // soft delete — ไฟล์จริงยังเก็บไว้เพื่อการตรวจสอบย้อนหลัง
      await tx.attachment.update({ where: { id }, data: { isDeleted: true } });
      await writeAudit(tx, a, { action: 'DELETE', entityType: 'Attachment', entityId: id, summary: `ลบไฟล์แนบ ${att.fileName}`, before: { fileName: att.fileName, sha256: att.sha256 } });
    });
    return { ok: 'ลบไฟล์แล้ว' };
  });
}
