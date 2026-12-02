import { ActionForm, SubmitButton } from '@/components/ActionForm';
import { loginAction } from '@/actions/auth';

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-900 to-brand-700 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-xl">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-600 text-xl font-bold text-white">FA</div>
          <h1>ระบบจัดการสินทรัพย์ถาวร</h1>
          <p className="text-sm text-slate-500">Fixed Asset Management System</p>
        </div>
        <ActionForm action={loginAction} className="space-y-4" hidden={{ next: next ?? '/' }}>
          <div>
            <label className="label" htmlFor="username">ชื่อผู้ใช้</label>
            <input id="username" name="username" className="input" autoComplete="username" required autoFocus />
          </div>
          <div>
            <label className="label" htmlFor="password">รหัสผ่าน</label>
            <input id="password" name="password" type="password" className="input" autoComplete="current-password" required />
          </div>
          <SubmitButton className="btn-primary w-full">เข้าสู่ระบบ</SubmitButton>
        </ActionForm>
      </div>
    </div>
  );
}
