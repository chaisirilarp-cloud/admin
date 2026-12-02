import { requirePage } from '@/server/session';
import { PageHeader, Card, KeyVal } from '@/components/ui';
import { ActionForm, SubmitButton } from '@/components/ActionForm';
import { changePasswordAction } from '@/actions/auth';
import { PERMISSIONS } from '@/lib/permissions';

export default async function Profile() {
  const a = await requirePage();
  return (
    <>
      <PageHeader title="ข้อมูลของฉัน" />
      <div className="grid max-w-5xl grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="บัญชีผู้ใช้">
          <KeyVal cols={2} items={[['ชื่อผู้ใช้', a.username], ['ชื่อ', a.fullName], ['บทบาท', a.roleName]]} />
          <h2 className="mb-2 mt-4 text-sm">สิทธิ์ของฉัน</h2>
          <ul className="list-inside list-disc text-sm text-slate-600">{a.permissions.map((p) => <li key={p}>{PERMISSIONS[p]?.name ?? p}</li>)}</ul>
        </Card>
        <Card title="เปลี่ยนรหัสผ่าน">
          <ActionForm action={changePasswordAction} className="space-y-3" resetOnSuccess>
            <input type="password" name="current" className="input" placeholder="รหัสผ่านปัจจุบัน" required />
            <input type="password" name="next" className="input" placeholder="รหัสผ่านใหม่ (≥ 8 ตัว)" required minLength={8} />
            <input type="password" name="confirm" className="input" placeholder="ยืนยันรหัสผ่านใหม่" required />
            <SubmitButton>เปลี่ยนรหัสผ่าน</SubmitButton>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
