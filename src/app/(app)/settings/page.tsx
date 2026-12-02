import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requirePage } from '@/server/session';
import { can } from '@/server/actor';
import { prisma } from '@/lib/db';
import { MASTER, type MasterKey } from '@/server/services/master';
import { getSettings } from '@/server/services/users';
import { PageHeader, Card, Field } from '@/components/ui';
import { ActionForm, SubmitButton } from '@/components/ActionForm';
import { saveSettingsAction } from '@/actions/admin';

export default async function Settings() {
  const a = await requirePage();
  if (!can(a, 'master.manage') && !can(a, 'settings.manage')) redirect('/forbidden');
  const counts = await Promise.all((Object.keys(MASTER) as MasterKey[]).map(async (k) => [k, await (prisma as never as Record<string, { count: () => Promise<number> }>)[MASTER[k].model].count()] as const));
  const s = await getSettings();
  return (
    <>
      <PageHeader title="ตั้งค่าระบบ" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {can(a, 'master.manage') && (
          <Card title="ข้อมูลพื้นฐาน (Master Data)" className="lg:col-span-2">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {counts.map(([k, n]) => (
                <Link key={k} href={`/settings/master/${k}`} className="flex items-center justify-between rounded-lg border border-slate-200 px-4 py-3 hover:border-brand-500 hover:bg-brand-50">
                  <span className="font-medium">{MASTER[k].label}</span><span className="text-sm text-slate-500">{n} รายการ →</span>
                </Link>
              ))}
            </div>
          </Card>
        )}
        {can(a, 'settings.manage') && (
          <div className="space-y-4">
            <Card title="ลำดับการอนุมัติ (Approval Matrix)">
              <p className="mb-3 text-sm text-slate-600">กำหนดขั้นตอน บทบาทผู้อนุมัติ และเงื่อนไขวงเงินของเอกสารแต่ละประเภท</p>
              <Link className="btn-secondary" href="/settings/approval">จัดการลำดับอนุมัติ →</Link>
            </Card>
            <Card title="ค่าทั่วไป">
              <ActionForm action={saveSettingsAction} className="space-y-3">
                <Field label="ชื่อองค์กร (แสดงบนรายงาน)" name="org.name" defaultValue={s['org.name']} />
                <Field label="เดือนเริ่มต้นปีบัญชี (1-12)" name="fiscal.startMonth" type="number" min={1} max={12} defaultValue={s['fiscal.startMonth']} />
                <SubmitButton>บันทึก</SubmitButton>
              </ActionForm>
            </Card>
          </div>
        )}
      </div>
    </>
  );
}
