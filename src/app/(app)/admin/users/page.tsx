import Link from 'next/link';
import { requirePage } from '@/server/session';
import { prisma } from '@/lib/db';
import { Card, PageHeader, Badge } from '@/components/ui';
import { fmtDateTime } from '@/lib/format';

export default async function Users() {
  await requirePage('user.manage');
  const users = await prisma.user.findMany({ include: { role: true, department: true }, orderBy: { username: 'asc' } });
  return (
    <>
      <PageHeader title="จัดการผู้ใช้งาน" actions={<Link className="btn-primary" href="/admin/users/new">+ เพิ่มผู้ใช้</Link>} />
      <Card bodyClass="overflow-x-auto">
        <table className="table">
          <thead><tr><th>ชื่อผู้ใช้</th><th>ชื่อ-นามสกุล</th><th>บทบาท</th><th>แผนก</th><th>อีเมล</th><th>เข้าระบบล่าสุด</th><th>สถานะ</th></tr></thead>
          <tbody>{users.map((u) => (
            <tr key={u.id}>
              <td><Link className="link" href={`/admin/users/${u.id}`}>{u.username}</Link></td><td>{u.fullName}</td><td>{u.role.name}</td><td>{u.department?.name ?? '-'}</td><td>{u.email}</td>
              <td className="whitespace-nowrap">{fmtDateTime(u.lastLoginAt)}</td>
              <td>{u.isActive ? <Badge className="bg-emerald-100 text-emerald-800">ใช้งาน</Badge> : <Badge className="bg-slate-200 text-slate-600">ปิดใช้งาน</Badge>}</td>
            </tr>))}</tbody>
        </table>
      </Card>
    </>
  );
}
