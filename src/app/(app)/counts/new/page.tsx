import { requirePage } from '@/server/session';
import { prisma } from '@/lib/db';
import { PageHeader, Field, Select, TextArea } from '@/components/ui';
import { ActionForm, SubmitButton } from '@/components/ActionForm';
import { createCountAction } from '@/actions/counts';
import { toDateInput } from '@/lib/format';

export default async function NewCount() {
  await requirePage('count.manage');
  const locations = await prisma.location.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } });
  const y = new Date().getFullYear();
  return (
    <>
      <PageHeader title="เปิดรอบการนับสินทรัพย์" subtitle="ระบบจะดึงรายการสินทรัพย์ตามทะเบียน ณ ที่ตั้งที่เลือกมาเป็นรายการที่ต้องนับ" />
      <ActionForm action={createCountAction} className="card card-body grid max-w-3xl grid-cols-1 gap-4 md:grid-cols-2">
        <Field label="ชื่อรอบการนับ" name="roundName" required defaultValue={`ตรวจนับประจำปี ${y + 543}`} />
        <Field label="ปีบัญชี (ค.ศ.)" name="fiscalYear" type="number" required defaultValue={y} />
        <Select label="ที่ตั้ง" name="locationId" required options={locations} placeholder="— เลือก —" />
        <Field label="วันที่นับ" name="countDate" type="date" required defaultValue={toDateInput(new Date())} />
        <TextArea label="หมายเหตุ / ทีมนับ" name="remark" className="md:col-span-2" />
        <div className="md:col-span-2"><SubmitButton>เปิดรอบการนับ</SubmitButton></div>
      </ActionForm>
    </>
  );
}
