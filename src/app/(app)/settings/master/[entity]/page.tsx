import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requirePage } from '@/server/session';
import { MASTER, isMasterKey, listMaster, type FieldDef } from '@/server/services/master';
import { PageHeader, Card, Badge } from '@/components/ui';
import { ActionForm, SubmitButton } from '@/components/ActionForm';
import { saveMasterAction, toggleMasterAction } from '@/actions/admin';

export default async function MasterPage({ params, searchParams }: { params: Promise<{ entity: string }>; searchParams: Promise<{ edit?: string }> }) {
  await requirePage('master.manage');
  const k = (await params).entity;
  if (!isMasterKey(k)) notFound();
  const { edit } = await searchParams;
  const def = MASTER[k];
  const fields = def.fields as FieldDef[];
  const rows = await listMaster(k);
  const refs = Object.fromEntries(await Promise.all(fields.filter((f) => f.type === 'ref').map(async (f) => [f.name, await listMaster(f.ref!)] as const)));
  const editing = edit ? rows.find((r) => r.id === Number(edit)) : undefined;
  const refName = (f: FieldDef, id: unknown) => { const r = refs[f.name]?.find((x) => x.id === id); return r ? `${r.code} - ${r.name}` : '-'; };

  const form = (row?: Record<string, unknown>) => (
    <ActionForm action={saveMasterAction} hidden={{ entity: k, id: (row?.id as number) ?? 0 }} className="grid grid-cols-1 gap-3 md:grid-cols-3" resetOnSuccess={!row}>
      {fields.map((f) => (
        <div key={f.name} className={f.type === 'textarea' ? 'md:col-span-3' : ''}>
          <label className="label">{f.label}{f.required && <span className="text-rose-500"> *</span>}</label>
          {f.type === 'ref' ? (
            <select name={f.name} className="input" required={f.required} defaultValue={(row?.[f.name] as number) ?? ''}>
              <option value="">— {f.required ? 'เลือก' : 'ไม่ระบุ'} —</option>
              {refs[f.name].filter((r) => r.isActive || r.id === row?.[f.name]).map((r) => <option key={r.id} value={r.id}>{r.code} - {r.name}</option>)}
            </select>
          ) : f.type === 'textarea' ? (
            <textarea name={f.name} className="input" rows={2} defaultValue={(row?.[f.name] as string) ?? ''} />
          ) : (
            <input name={f.name} type={f.type === 'number' ? 'number' : 'text'} className="input" required={f.required} maxLength={f.max} defaultValue={(row?.[f.name] as string) ?? ''} />
          )}
        </div>
      ))}
      <div className="flex items-end gap-2"><SubmitButton>{row ? 'บันทึกการแก้ไข' : '+ เพิ่ม'}</SubmitButton>{row && <Link className="btn-secondary" href={`/settings/master/${k}`}>ยกเลิก</Link>}</div>
    </ActionForm>
  );

  return (
    <>
      <PageHeader title={`ข้อมูลพื้นฐาน: ${def.label}`} subtitle={<Link className="link" href="/settings">← กลับหน้าตั้งค่า</Link>} />
      <Card title={editing ? `แก้ไข ${editing.code}` : `เพิ่ม${def.label}`} className="mb-4">{form(editing)}</Card>
      <Card bodyClass="overflow-x-auto">
        <table className="table">
          <thead><tr>{fields.filter((f) => f.type !== 'textarea').map((f) => <th key={f.name}>{f.label}</th>)}<th>สถานะ</th><th></th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id} className={r.isActive ? '' : 'opacity-50'}>
              {fields.filter((f) => f.type !== 'textarea').map((f) => <td key={f.name}>{f.type === 'ref' ? refName(f, r[f.name]) : String(r[f.name] ?? '-')}</td>)}
              <td>{r.isActive ? <Badge className="bg-emerald-100 text-emerald-800">ใช้งาน</Badge> : <Badge className="bg-slate-200 text-slate-600">ปิดใช้งาน</Badge>}</td>
              <td className="whitespace-nowrap">
                <div className="flex gap-1">
                  <Link className="btn-secondary btn-sm" href={`?edit=${r.id}`}>แก้ไข</Link>
                  <ActionForm action={toggleMasterAction} hidden={{ entity: k, id: r.id }}><SubmitButton className="btn-secondary btn-sm">{r.isActive ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}</SubmitButton></ActionForm>
                </div>
              </td>
            </tr>))}</tbody>
        </table>
      </Card>
    </>
  );
}
