import Link from 'next/link';
import { requirePage } from '@/server/session';
import { prisma } from '@/lib/db';
import { Card, PageHeader } from '@/components/ui';
import { PERMISSIONS, ALL_PERMISSIONS } from '@/lib/permissions';

export default async function Roles() {
  await requirePage('user.manage');
  const roles = await prisma.role.findMany({ include: { permissions: { include: { permission: true } }, _count: { select: { users: true } } }, orderBy: { id: 'asc' } });
  return (
    <>
      <PageHeader title="บทบาทและสิทธิ์" subtitle="ตารางสิทธิ์ (Permission Matrix) ของแต่ละบทบาท" actions={<Link className="btn-primary" href="/admin/roles/new">+ เพิ่มบทบาท</Link>} />
      <Card bodyClass="overflow-x-auto">
        <table className="table">
          <thead><tr><th>สิทธิ์</th>{roles.map((r) => <th key={r.id} className="text-center"><Link className="link normal-case" href={`/admin/roles/${r.id}`}>{r.name}</Link><div className="font-normal normal-case text-slate-400">{r._count.users} คน</div></th>)}</tr></thead>
          <tbody>{ALL_PERMISSIONS.map((p) => (
            <tr key={p}>
              <td><div>{PERMISSIONS[p].name}</div><div className="font-mono text-xs text-slate-400">{p}</div></td>
              {roles.map((r) => <td key={r.id} className="text-center">{r.permissions.some((x) => x.permission.code === p) ? <span className="text-emerald-600">●</span> : <span className="text-slate-200">○</span>}</td>)}
            </tr>))}</tbody>
        </table>
      </Card>
    </>
  );
}
