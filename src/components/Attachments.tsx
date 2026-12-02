import { prisma } from '@/lib/db';
import type { Actor } from '@/server/actor';
import { can } from '@/server/actor';
import type { EntityType } from '@/server/attachments';
import { uploadAttachmentAction, deleteAttachmentAction } from '@/actions/transactions';
import { ActionForm, SubmitButton } from './ActionForm';
import { Card } from './ui';
import { fmtBytes, fmtDateTime } from '@/lib/format';

export async function Attachments({ actor, entityType, entityId, readOnly }: { actor: Actor; entityType: EntityType; entityId: number; readOnly?: boolean }) {
  const files = await prisma.attachment.findMany({ where: { entityType, entityId, isDeleted: false }, include: { uploadedBy: { select: { fullName: true } } }, orderBy: { uploadedAt: 'desc' } });
  const canUpload = can(actor, 'attachment.upload') && !readOnly;
  return (
    <Card title={`เอกสารแนบ (${files.length})`}>
      {files.length === 0 ? <p className="text-sm text-slate-500">ยังไม่มีเอกสารแนบ</p> : (
        <ul className="divide-y divide-slate-100 text-sm">
          {files.map((f) => (
            <li key={f.id} className="flex items-center justify-between gap-2 py-2">
              <div className="min-w-0">
                <a className="link block truncate" href={`/api/attachments/${f.id}`} target="_blank">{f.mimeType.startsWith('image/') ? '🖼 ' : '📄 '}{f.fileName}</a>
                <div className="text-xs text-slate-500">{fmtBytes(f.sizeBytes)} · {f.uploadedBy.fullName} · {fmtDateTime(f.uploadedAt)}</div>
              </div>
              <div className="flex shrink-0 gap-1">
                <a className="btn-secondary btn-sm" href={`/api/attachments/${f.id}?download=1`}>ดาวน์โหลด</a>
                {canUpload && (f.uploadedById === actor.id || can(actor, 'asset.edit')) && (
                  <ActionForm action={deleteAttachmentAction} hidden={{ id: f.id }} confirm={`ลบไฟล์ ${f.fileName}?`}>
                    <SubmitButton className="btn-secondary btn-sm text-rose-600">ลบ</SubmitButton>
                  </ActionForm>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {canUpload && (
        <ActionForm action={uploadAttachmentAction} className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3" hidden={{ entityType, entityId }} resetOnSuccess>
          <input type="file" name="files" multiple className="text-sm" required />
          <SubmitButton className="btn-secondary btn-sm">อัปโหลด</SubmitButton>
        </ActionForm>
      )}
    </Card>
  );
}
