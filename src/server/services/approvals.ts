import type { DocType } from '@prisma/client';
import { prisma } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { type Actor, assertCan, can } from '../actor';
import { getSteps, isEligible, type Step } from '../approval';
import { actOnAssetCreate } from './assets';
import { actOnTransfer, cancelTransfer } from './transfers';
import { actOnDisposal, cancelDisposal } from './disposals';

export type InboxItem = {
  docType: DocType; docId: number; docNo: string; title: string; requester: string; requestedAt: Date;
  stepNo: number; stepName: string; amount: number; href: string;
};

/** เอกสารที่ผู้ใช้คนนี้ต้องอนุมัติ ณ ตอนนี้ */
export async function myInbox(actor: Actor): Promise<InboxItem[]> {
  if (!can(actor, 'approval.act')) return [];
  const [assets, transfers, disposals, createSteps, trfSteps, dspStepsAll] = await Promise.all([
    prisma.asset.findMany({ where: { createStatus: 'PENDING', status: 'DRAFT' }, include: { createdBy: true } }),
    prisma.assetTransfer.findMany({ where: { status: 'PENDING' }, include: { asset: true, requestedBy: true } }),
    prisma.assetDisposal.findMany({ where: { status: 'PENDING' }, include: { asset: true, requestedBy: true } }),
    getSteps(prisma, 'ASSET_CREATE', Number.MAX_SAFE_INTEGER),
    getSteps(prisma, 'ASSET_TRANSFER', Number.MAX_SAFE_INTEGER),
    getSteps(prisma, 'ASSET_DISPOSAL', Number.MAX_SAFE_INTEGER),
  ]);
  const find = (steps: Step[], no: number) => steps.find((s) => s.stepNo === no);
  const out: InboxItem[] = [];
  for (const a of assets) {
    const s = find(createSteps, a.createStep);
    if (s && isEligible(actor, s, { requesterId: a.createdById, assetDepartmentId: a.departmentId, amount: Number(a.cost) }))
      out.push({ docType: 'ASSET_CREATE', docId: a.id, docNo: a.assetNo, title: a.name, requester: a.createdBy.fullName, requestedAt: a.createdAt, stepNo: s.stepNo, stepName: s.stepName, amount: Number(a.cost), href: `/assets/${a.id}` });
  }
  for (const t of transfers) {
    const s = find(trfSteps, t.currentStep);
    if (s && isEligible(actor, s, { requesterId: t.requestedById, assetDepartmentId: t.fromDepartmentId, destDepartmentId: t.toDepartmentId, amount: Number(t.asset.cost) }))
      out.push({ docType: 'ASSET_TRANSFER', docId: t.id, docNo: t.docNo, title: `${t.asset.assetNo} ${t.asset.name}`, requester: t.requestedBy.fullName, requestedAt: t.requestDate, stepNo: s.stepNo, stepName: s.stepName, amount: Number(t.asset.cost), href: `/transfers/${t.id}` });
  }
  for (const r of disposals) {
    const s = find(dspStepsAll, r.currentStep);
    if (s && isEligible(actor, s, { requesterId: r.requestedById, assetDepartmentId: r.asset.departmentId, amount: Number(r.cost) }))
      out.push({ docType: 'ASSET_DISPOSAL', docId: r.id, docNo: r.docNo, title: `${r.asset.assetNo} ${r.asset.name}`, requester: r.requestedBy.fullName, requestedAt: r.requestDate, stepNo: s.stepNo, stepName: s.stepName, amount: Number(r.cost), href: `/disposals/${r.id}` });
  }
  return out.sort((a, b) => a.requestedAt.getTime() - b.requestedAt.getTime());
}

export async function act(actor: Actor, docType: DocType, docId: number, action: 'APPROVE' | 'REJECT' | 'CANCEL', comment?: string) {
  if (action === 'CANCEL') {
    if (docType === 'ASSET_TRANSFER') return cancelTransfer(actor, docId, comment);
    if (docType === 'ASSET_DISPOSAL') return cancelDisposal(actor, docId, comment);
    throw new AppError('เอกสารประเภทนี้ยกเลิกไม่ได้');
  }
  assertCan(actor, 'approval.act');
  if (docType === 'ASSET_CREATE') return actOnAssetCreate(actor, docId, action, comment);
  if (docType === 'ASSET_TRANSFER') return actOnTransfer(actor, docId, action, comment);
  if (docType === 'ASSET_DISPOSAL') return actOnDisposal(actor, docId, action, comment);
  throw new AppError('ประเภทเอกสารไม่ถูกต้อง');
}

/** เส้นทางการอนุมัติ (ขั้นทั้งหมด + ประวัติ) สำหรับแสดงในหน้าเอกสาร */
export async function approvalTrail(docType: DocType, docId: number, amount: number, currentStep: number, isPending: boolean) {
  const [steps, history] = await Promise.all([
    getSteps(prisma, docType, amount),
    prisma.approvalHistory.findMany({ where: { docType, docId }, include: { actor: { select: { fullName: true } } }, orderBy: { actedAt: 'asc' } }),
  ]);
  return {
    steps: steps.map((s) => ({ stepNo: s.stepNo, stepName: s.stepName, roleName: s.role.name, scope: s.scope, isCurrent: isPending && s.stepNo === currentStep, isDone: isPending ? s.stepNo < currentStep : history.some((h) => h.stepNo === s.stepNo && h.action === 'APPROVE') })),
    history,
    currentStep: steps.find((s) => s.stepNo === currentStep) ?? null,
  };
}

export async function canActOn(actor: Actor, docType: DocType, currentStep: number, ctx: Parameters<typeof isEligible>[2]) {
  const steps = await getSteps(prisma, docType, ctx.amount);
  const s = steps.find((x) => x.stepNo === currentStep);
  return !!s && isEligible(actor, s, ctx);
}
