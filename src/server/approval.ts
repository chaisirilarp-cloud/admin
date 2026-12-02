import type { ApprovalAction, ApprovalMatrix, DocType, Role } from '@prisma/client';
import type { Tx } from '@/lib/db';
import { AppError, ForbiddenError } from '@/lib/errors';
import type { Actor } from './actor';
import { can } from './actor';

export type Step = ApprovalMatrix & { role: Role };

export type DocContext = {
  requesterId: number;
  assetDepartmentId: number;
  destDepartmentId?: number | null;
  amount: number; // ใช้กับเงื่อนไข minAmount
};

/** ขั้นอนุมัติที่ใช้กับเอกสารนี้ (กรองตามวงเงิน) เรียงตาม stepNo */
export async function getSteps(tx: Tx, docType: DocType, amount: number): Promise<Step[]> {
  const rows = await tx.approvalMatrix.findMany({
    where: { docType, isActive: true },
    include: { role: true },
    orderBy: { stepNo: 'asc' },
  });
  return rows.filter((r) => r.minAmount == null || amount >= Number(r.minAmount));
}

export function firstStepNo(steps: Step[]): number | null {
  return steps.length ? steps[0].stepNo : null;
}

export function nextStepNo(steps: Step[], current: number): number | null {
  const n = steps.find((s) => s.stepNo > current);
  return n ? n.stepNo : null;
}

/** ผู้ใช้คนนี้เป็นผู้อนุมัติของขั้นนี้ได้หรือไม่ */
export function isEligible(actor: Actor, step: Step, ctx: DocContext): boolean {
  if (!can(actor, 'approval.act')) return false;
  if (actor.id === ctx.requesterId) return false; // แบ่งแยกหน้าที่: ผู้ร้องขออนุมัติเองไม่ได้
  if (actor.roleId !== step.roleId) return false;
  if (step.scope === 'DEST_DEPARTMENT') return actor.departmentId != null && actor.departmentId === ctx.destDepartmentId;
  if (step.scope === 'ASSET_DEPARTMENT') return actor.departmentId != null && actor.departmentId === ctx.assetDepartmentId;
  return true;
}

export function assertEligible(actor: Actor, steps: Step[], currentStep: number, ctx: DocContext): Step {
  const step = steps.find((s) => s.stepNo === currentStep);
  if (!step) throw new AppError('ไม่พบขั้นตอนการอนุมัติปัจจุบันของเอกสาร');
  if (!isEligible(actor, step, ctx)) {
    throw new ForbiddenError(`ขั้นนี้ (${step.stepName}) ต้องอนุมัติโดยบทบาท "${step.role.name}"${step.scope !== 'ANY' ? ' ของแผนกที่เกี่ยวข้อง' : ''} และต้องไม่ใช่ผู้ร้องขอ`);
  }
  return step;
}

export async function recordApproval(
  tx: Tx,
  actor: Actor,
  d: { docType: DocType; docId: number; docNo: string; stepNo: number; stepName: string; action: ApprovalAction; comment?: string | null },
) {
  await tx.approvalHistory.create({
    data: { ...d, comment: d.comment || null, actorId: actor.id },
  });
}
