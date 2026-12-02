import { notFound } from 'next/navigation';
import { requirePage } from '@/server/session';
import { prisma } from '@/lib/db';
import { PageHeader, Field } from '@/components/ui';
import { ActionForm, SubmitButton } from '@/components/ActionForm';
import { saveRoleAction } from '@/actions/admin';
import { PERMISSIONS, ALL_PERMISSIONS } from '@/lib/permissions';

export default async function RoleEdit({ params }: { params: Promise<{ id: string }> }) {
  await requirePage('user.manage');
  const p = (await params).id;
  const isNew = p === 'new';
  const r = isNew ? null : await prisma.role.findUnique({ where: { id: Number(p) }, include: { permissions: { include: { permission: true } } } });
  if (!isNew && !r) notFound();
  const has = new Set(r?.permissions.map((x) => x.permission.code));
  const modules = [...new Set(ALL_PERMISSIONS.map((x) => PERMISSIONS[x].module))];
  return (
    <>
      <PageHeader title={isNew ? 'เพิ่มบทบาท' : `แก้ไขบทบาท: ${r!.name}`} />
      <ActionForm action={saveRoleAction} hidden={{ id: r?.id ?? 0 }} className="card card-body max-w-4xl space-y-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Field label="รหัสบทบาท" name="code" required defaultValue={r?.code} readOnly={r?.isSystem} />
          <Field label="ชื่อบทบาท" name="name" required defaultValue={r?.name} />
          <Field label="คำอธิบาย" name="description" defaultValue={r?.description} />
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {modules.map((m) => (
            <fieldset key={m} className="rounded-lg border border-slate-200 p-3">
              <legend className="px-1 text-sm font-semibold">{m}</legend>
              {ALL_PERMISSIONS.filter((x) => PERMISSIONS[x].module === m).map((x) => (
                <label key={x} className="flex items-center gap-2 py-0.5 text-sm"><input type="checkbox" name="perm" value={x} defaultChecked={has.has(x)} /> {PERMISSIONS[x].name}</label>
              ))}
            </fieldset>
          ))}
        </div>
        <div className="flex gap-2"><SubmitButton>บันทึก</SubmitButton><a className="btn-secondary" href="/admin/roles">ยกเลิก</a></div>
      </ActionForm>
    </>
  );
}
