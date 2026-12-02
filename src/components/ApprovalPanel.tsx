import type { DocType } from '@prisma/client';
import { approvalTrail, canActOn } from '@/server/services/approvals';
import type { Actor } from '@/server/actor';
import { approvalAction } from '@/actions/transactions';
import { ActionForm, SubmitButton } from './ActionForm';
import { Card } from './ui';
import { APPROVAL_ACTION } from '@/lib/labels';
import { fmtDateTime } from '@/lib/format';

type Props = {
  actor: Actor; docType: DocType; docId: number; amount: number; currentStep: number; isPending: boolean;
  ctx: { requesterId: number; assetDepartmentId: number; destDepartmentId?: number | null };
  returnTo: string;
  cancellable?: boolean;
};

/** แสดงลำดับขั้นอนุมัติ ประวัติ และปุ่มอนุมัติ/ไม่อนุมัติสำหรับผู้มีสิทธิ์ในขั้นปัจจุบัน */
export async function ApprovalPanel({ actor, docType, docId, amount, currentStep, isPending, ctx, cancellable, returnTo }: Props) {
  const trail = await approvalTrail(docType, docId, amount, currentStep, isPending);
  const eligible = isPending && (await canActOn(actor, docType, currentStep, { ...ctx, amount }));
  const canCancel = isPending && cancellable && ctx.requesterId === actor.id;
  return (
    <Card title="ขั้นตอนการอนุมัติ">
      <ol className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <li className="badge bg-slate-100 text-slate-700">ผู้ร้องขอ</li>
        {trail.steps.map((s) => (
          <li key={s.stepNo} className="flex items-center gap-2">
            <span className="text-slate-300">→</span>
            <span className={`badge ${s.isCurrent ? 'bg-amber-100 text-amber-800 ring-2 ring-amber-300' : s.isDone ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}`} title={s.roleName}>
              {s.isDone ? '✓ ' : ''}{s.stepNo}. {s.stepName}
            </span>
          </li>
        ))}
      </ol>
      <ul className="space-y-2 border-l-2 border-slate-200 pl-4 text-sm">
        {trail.history.map((h) => (
          <li key={h.id}>
            <span className={`font-medium ${h.action === 'REJECT' ? 'text-rose-700' : h.action === 'APPROVE' ? 'text-emerald-700' : 'text-slate-700'}`}>{APPROVAL_ACTION[h.action]}</span>{' '}
            · {h.stepName} · {h.actor.fullName} · <span className="text-slate-500">{fmtDateTime(h.actedAt)}</span>
            {h.comment && <div className="text-slate-600">“{h.comment}”</div>}
          </li>
        ))}
      </ul>
      {isPending && trail.currentStep && !eligible && (
        <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">รอ <b>{trail.currentStep.role.name}</b> ดำเนินการในขั้น “{trail.currentStep.stepName}”</p>
      )}
      {eligible && (
        <ActionForm action={approvalAction} className="mt-4 space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-4" hidden={{ docType, docId, returnTo }}>
          <div className="text-sm font-medium text-amber-900">คุณเป็นผู้อนุมัติขั้น “{trail.currentStep?.stepName}”</div>
          <textarea name="comment" className="input" rows={2} placeholder="ความเห็น (จำเป็นเมื่อไม่อนุมัติ)" />
          <div className="flex gap-2">
            <SubmitButton className="btn-success" name="decision" value="APPROVE">✓ อนุมัติ</SubmitButton>
            <SubmitButton className="btn-danger" name="decision" value="REJECT">✕ ไม่อนุมัติ</SubmitButton>
          </div>
        </ActionForm>
      )}
      {canCancel && (
        <ActionForm action={approvalAction} className="mt-3" hidden={{ docType, docId, decision: 'CANCEL', returnTo }} confirm="ยืนยันยกเลิกคำขอนี้?">
          <SubmitButton className="btn-secondary btn-sm">ยกเลิกคำขอ</SubmitButton>
        </ActionForm>
      )}
    </Card>
  );
}
