import Link from 'next/link';
import { requirePage } from '@/server/session';
import { myInbox } from '@/server/services/approvals';
import { prisma } from '@/lib/db';
import { Card, PageHeader, Empty, Badge } from '@/components/ui';
import { ActionForm, SubmitButton } from '@/components/ActionForm';
import { approvalAction } from '@/actions/transactions';
import { DOC_TYPE, APPROVAL_ACTION } from '@/lib/labels';
import { fmtDateTime, fmtMoney } from '@/lib/format';

export default async function Approvals() {
  const actor = await requirePage('approval.act');
  const [inbox, done] = await Promise.all([
    myInbox(actor),
    prisma.approvalHistory.findMany({ where: { actorId: actor.id, action: { in: ['APPROVE', 'REJECT'] } }, orderBy: { id: 'desc' }, take: 20 }),
  ]);
  const href = (t: string, id: number) => (t === 'ASSET_CREATE' ? `/assets/${id}` : t === 'ASSET_TRANSFER' ? `/transfers/${id}` : `/disposals/${id}`);
  return (
    <>
      <PageHeader title="เอกสารรออนุมัติ" subtitle={`บทบาท: ${actor.roleName} · แสดงเฉพาะเอกสารที่อยู่ในขั้นที่คุณมีสิทธิ์อนุมัติ`} />
      <Card bodyClass="overflow-x-auto">
        {inbox.length === 0 ? <Empty>ไม่มีเอกสารรออนุมัติ 🎉</Empty> : (
          <table className="table">
            <thead><tr><th>ประเภท</th><th>เลขที่</th><th>รายการ</th><th className="num">มูลค่า</th><th>ผู้ร้องขอ</th><th>วันที่ขอ</th><th>ขั้นปัจจุบัน</th><th className="no-print">ดำเนินการ</th></tr></thead>
            <tbody>{inbox.map((i) => (
              <tr key={`${i.docType}-${i.docId}`}>
                <td><Badge className="bg-amber-100 text-amber-800">{DOC_TYPE[i.docType]}</Badge></td>
                <td><Link className="link" href={i.href}>{i.docNo}</Link></td><td>{i.title}</td><td className="num">{fmtMoney(i.amount)}</td>
                <td>{i.requester}</td><td className="whitespace-nowrap">{fmtDateTime(i.requestedAt)}</td><td>{i.stepName}</td>
                <td className="no-print">
                  <div className="flex gap-1">
                    <ActionForm action={approvalAction} hidden={{ docType: i.docType, docId: i.docId, decision: 'APPROVE', returnTo: '/approvals' }} confirm={`อนุมัติ ${i.docNo}?`}>
                      <SubmitButton className="btn-success btn-sm">อนุมัติ</SubmitButton>
                    </ActionForm>
                    <Link className="btn-secondary btn-sm" href={i.href}>ดู/ไม่อนุมัติ</Link>
                  </div>
                </td>
              </tr>))}</tbody>
          </table>
        )}
      </Card>
      <Card title="ประวัติการอนุมัติของฉัน (20 รายการล่าสุด)" className="mt-4">
        {done.length === 0 ? <Empty /> : (
          <ul className="space-y-1 text-sm">{done.map((h) => (
            <li key={h.id}>{fmtDateTime(h.actedAt)} · <b className={h.action === 'REJECT' ? 'text-rose-700' : 'text-emerald-700'}>{APPROVAL_ACTION[h.action]}</b> · {DOC_TYPE[h.docType]} <Link className="link" href={href(h.docType, h.docId)}>{h.docNo}</Link> · {h.stepName}{h.comment ? ` — “${h.comment}”` : ''}</li>
          ))}</ul>
        )}
      </Card>
    </>
  );
}
