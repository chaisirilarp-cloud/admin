import type { Prisma } from '@prisma/client';
import { requirePage } from '@/server/session';
import { prisma } from '@/lib/db';
import { Card, PageHeader, FilterBar, Select, Empty, Pagination } from '@/components/ui';
import { fmtDateTime } from '@/lib/format';

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ q?: string; action?: string; entityType?: string; userId?: string; from?: string; to?: string; page?: string }> }) {
  await requirePage('audit.view');
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page || 1));
  const where: Prisma.AuditLogWhereInput = {
    ...(sp.action ? { action: sp.action } : {}),
    ...(sp.entityType ? { entityType: sp.entityType } : {}),
    ...(sp.userId ? { userId: Number(sp.userId) } : {}),
    ...(sp.q ? { OR: [{ summary: { contains: sp.q, mode: 'insensitive' } }, { entityId: sp.q }] } : {}),
    ...(sp.from || sp.to ? { occurredAt: { ...(sp.from ? { gte: new Date(sp.from) } : {}), ...(sp.to ? { lte: new Date(`${sp.to}T23:59:59`) } : {}) } } : {}),
  };
  const [rows, total, actions, entities, users] = await Promise.all([
    prisma.auditLog.findMany({ where, include: { user: { select: { fullName: true, username: true } } }, orderBy: { id: 'desc' }, take: 50, skip: (page - 1) * 50 }),
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({ distinct: ['action'], select: { action: true }, orderBy: { action: 'asc' } }),
    prisma.auditLog.findMany({ distinct: ['entityType'], select: { entityType: true }, orderBy: { entityType: 'asc' } }),
    prisma.user.findMany({ orderBy: { fullName: 'asc' }, select: { id: true, fullName: true } }),
  ]);
  return (
    <>
      <PageHeader title="ประวัติการทำงาน (Audit Log)" subtitle="บันทึกทุกการเปลี่ยนแปลงในระบบ — ข้อมูลนี้แก้ไขหรือลบไม่ได้ (บังคับที่ระดับฐานข้อมูล)" />
      <FilterBar action="/audit">
        <div><label className="label">ค้นหา</label><input name="q" className="input" defaultValue={sp.q} placeholder="ข้อความ / รหัสอ้างอิง" /></div>
        <Select name="action" label="การกระทำ" defaultValue={sp.action} options={actions.map((a) => ({ id: a.action, label: a.action }))} />
        <Select name="entityType" label="ข้อมูล" defaultValue={sp.entityType} options={entities.map((a) => ({ id: a.entityType, label: a.entityType }))} />
        <Select name="userId" label="ผู้ใช้" defaultValue={sp.userId} options={users} />
        <div><label className="label">ตั้งแต่</label><input type="date" name="from" className="input" defaultValue={sp.from} /></div>
        <div><label className="label">ถึง</label><input type="date" name="to" className="input" defaultValue={sp.to} /></div>
      </FilterBar>
      <Card bodyClass="overflow-x-auto">
        {rows.length === 0 ? <Empty /> : (
          <table className="table">
            <thead><tr><th>เวลา</th><th>ผู้ใช้</th><th>การกระทำ</th><th>ข้อมูล</th><th>รายละเอียด</th><th>IP</th></tr></thead>
            <tbody>{rows.map((l) => (
              <tr key={String(l.id)}>
                <td className="whitespace-nowrap">{fmtDateTime(l.occurredAt)}</td>
                <td>{l.user ? `${l.user.fullName} (${l.user.username})` : 'ระบบ'}</td>
                <td><span className="badge bg-slate-100 font-mono">{l.action}</span></td>
                <td className="whitespace-nowrap font-mono text-xs">{l.entityType}{l.entityId ? `#${l.entityId}` : ''}</td>
                <td>
                  {l.summary}
                  {(l.before || l.after) && (
                    <details className="mt-1 text-xs"><summary className="cursor-pointer text-brand-600">ข้อมูลก่อน/หลัง</summary>
                      <div className="mt-1 grid gap-2 md:grid-cols-2">
                        {l.before && <pre className="overflow-x-auto rounded bg-rose-50 p-2">{JSON.stringify(l.before, null, 1)}</pre>}
                        {l.after && <pre className="overflow-x-auto rounded bg-emerald-50 p-2">{JSON.stringify(l.after, null, 1)}</pre>}
                      </div>
                    </details>
                  )}
                </td>
                <td className="text-xs text-slate-500">{l.ipAddress}</td>
              </tr>))}</tbody>
          </table>
        )}
        <Pagination page={page} pageSize={50} total={total} params={sp} />
      </Card>
    </>
  );
}
