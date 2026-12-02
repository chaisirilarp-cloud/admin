import { notFound } from 'next/navigation';
import { requirePage } from '@/server/session';
import { prisma } from '@/lib/db';
import { PageHeader, Card, Field, Select } from '@/components/ui';
import { ActionForm, SubmitButton } from '@/components/ActionForm';
import { saveUserAction, resetPasswordAction } from '@/actions/admin';

export default async function UserEdit({ params }: { params: Promise<{ id: string }> }) {
  await requirePage('user.manage');
  const p = (await params).id;
  const isNew = p === 'new';
  const u = isNew ? null : await prisma.user.findUnique({ where: { id: Number(p) } });
  if (!isNew && !u) notFound();
  const [roles, depts] = await Promise.all([prisma.role.findMany({ orderBy: { name: 'asc' } }), prisma.department.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } })]);
  return (
    <>
      <PageHeader title={isNew ? 'เพิ่มผู้ใช้' : `แก้ไขผู้ใช้ ${u!.username}`} />
      <div className="grid max-w-5xl grid-cols-1 gap-4 lg:grid-cols-3">
        <Card title="ข้อมูลผู้ใช้" className="lg:col-span-2">
          <ActionForm action={saveUserAction} hidden={{ id: u?.id ?? 0 }} className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label="ชื่อผู้ใช้" name="username" required defaultValue={u?.username} disabled={!isNew} />
            <Field label="ชื่อ-นามสกุล" name="fullName" required defaultValue={u?.fullName} />
            <Field label="อีเมล" name="email" type="email" defaultValue={u?.email} />
            <Select label="บทบาท" name="roleId" required options={roles} defaultValue={u?.roleId} placeholder="— เลือก —" />
            <Select label="แผนก" name="departmentId" options={depts} defaultValue={u?.departmentId} placeholder="— ไม่ระบุ —" />
            {isNew ? <Field label="รหัสผ่านเริ่มต้น (≥ 8 ตัว)" name="password" type="password" required minLength={8} />
              : <label className="flex items-center gap-2 pt-6 text-sm"><input type="checkbox" name="isActive" defaultChecked={u!.isActive} /> เปิดใช้งานบัญชี</label>}
            <div className="md:col-span-2 flex gap-2"><SubmitButton>บันทึก</SubmitButton><a className="btn-secondary" href="/admin/users">ยกเลิก</a></div>
          </ActionForm>
        </Card>
        {!isNew && (
          <Card title="รีเซ็ตรหัสผ่าน">
            <ActionForm action={resetPasswordAction} hidden={{ id: u!.id }} className="space-y-3" resetOnSuccess>
              <input name="password" type="password" className="input" placeholder="รหัสผ่านใหม่ (≥ 8 ตัว)" required minLength={8} />
              <SubmitButton className="btn-secondary">รีเซ็ต</SubmitButton>
            </ActionForm>
          </Card>
        )}
      </div>
    </>
  );
}
