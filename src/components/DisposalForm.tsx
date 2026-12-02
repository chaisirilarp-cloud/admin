'use client';
import { useMemo, useState } from 'react';
import { ActionForm, SubmitButton } from './ActionForm';
import { createDisposalAction } from '@/actions/transactions';
import { calcDepreciation } from '@/lib/depreciation';
import { fmtMoney, toDateInput } from '@/lib/format';

type AssetDep = { id: number; cost: number; salvageValue: number; usefulLifeMonths: number; acquisitionDate: string; methodCode: string };

export function DisposalForm({ asset }: { asset: AssetDep }) {
  const [type, setType] = useState('SALE');
  const [date, setDate] = useState(toDateInput(new Date()));
  const [sale, setSale] = useState(0);
  const calc = useMemo(() => {
    const d = calcDepreciation({ ...asset, acquisitionDate: new Date(asset.acquisitionDate) }, date ? new Date(date) : new Date());
    const s = type === 'WRITE_OFF' || type === 'DONATION' ? 0 : sale;
    return { ...d, sale: s, gl: s - d.bookValue };
  }, [asset, type, date, sale]);
  const noSale = type === 'WRITE_OFF' || type === 'DONATION';
  return (
    <ActionForm action={createDisposalAction} hidden={{ assetId: asset.id }} className="card card-body space-y-4">
      <h2>2. รายละเอียดการจำหน่าย/ตัดบัญชี</h2>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div><label className="label">ประเภท *</label>
          <select name="disposalType" className="input" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="SALE">จำหน่าย (ขาย)</option><option value="SCRAP">ทำลาย/ขายซาก</option><option value="DONATION">บริจาค</option><option value="WRITE_OFF">ตัดบัญชี (สูญหาย/ชำรุดใช้การไม่ได้)</option>
          </select></div>
        <div><label className="label">วันที่จำหน่าย *</label><input type="date" name="disposalDate" className="input" required value={date} onChange={(e) => setDate(e.target.value)} /></div>
        <div><label className="label">ราคาขาย (บาท){!noSale && ' *'}</label><input type="number" step="0.01" min="0" name="saleAmount" className="input" disabled={noSale} value={noSale ? 0 : sale} onChange={(e) => setSale(Number(e.target.value) || 0)} /></div>
        <div><label className="label">ผู้ซื้อ / ผู้รับ</label><input name="buyer" className="input" maxLength={200} /></div>
        <div className="md:col-span-2"><label className="label">เหตุผล *</label><textarea name="reason" className="input" rows={3} required minLength={3} /></div>
        <div className="md:col-span-2"><label className="label">เอกสารแนบ (ใบเสนอราคา, รูปถ่ายสภาพ, รายงานตรวจสอบ)</label><input type="file" name="files" multiple className="text-sm" /></div>
      </div>
      <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-4 text-sm md:grid-cols-5">
        <div><div className="text-slate-500">ราคาทุน</div><div className="font-semibold tabular-nums">{fmtMoney(asset.cost)}</div></div>
        <div><div className="text-slate-500">ค่าเสื่อมสะสม</div><div className="font-semibold tabular-nums">{fmtMoney(calc.accumDep)}</div></div>
        <div><div className="text-slate-500">มูลค่าตามบัญชี</div><div className="font-semibold tabular-nums">{fmtMoney(calc.bookValue)}</div></div>
        <div><div className="text-slate-500">ราคาขาย</div><div className="font-semibold tabular-nums">{fmtMoney(calc.sale)}</div></div>
        <div><div className="text-slate-500">กำไร (ขาดทุน)</div><div className={`font-semibold tabular-nums ${calc.gl < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>{fmtMoney(calc.gl)}</div></div>
      </div>
      <p className="text-sm text-slate-500">ลำดับอนุมัติ: ผู้ร้องขอ → ทีมสินทรัพย์ → ผู้จัดการแผนก → CFO → CEO (ระบบคำนวณมูลค่าใหม่ฝั่งเซิร์ฟเวอร์เมื่อบันทึก)</p>
      <SubmitButton>ส่งคำขออนุมัติ</SubmitButton>
    </ActionForm>
  );
}
