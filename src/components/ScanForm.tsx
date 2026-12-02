'use client';
import { useActionState, useEffect, useRef } from 'react';
import { scanAction } from '@/actions/counts';

/** ช่องสแกน: รองรับเครื่องอ่านบาร์โค้ด USB/Bluetooth (พิมพ์รหัส + Enter) และพิมพ์มือ */
export function ScanForm({ headerId }: { headerId: number }) {
  const [state, action, pending] = useActionState(scanAction, undefined);
  const codeRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (state?.ok && codeRef.current) codeRef.current.value = '';
    codeRef.current?.focus();
  }, [state]);
  const gps = () => navigator.geolocation?.getCurrentPosition((p) => {
    const el = document.getElementById('position') as HTMLInputElement | null;
    if (el) el.value = `${p.coords.latitude.toFixed(6)},${p.coords.longitude.toFixed(6)}`;
  });
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="headerId" value={headerId} />
      {state?.error && <div className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{state.error}</div>}
      {state?.ok && <div className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{state.ok}</div>}
      <div className="flex gap-2">
        <input ref={codeRef} name="code" className="input font-mono text-lg" placeholder="สแกน/พิมพ์ เลขที่สินทรัพย์ ครุภัณฑ์ หรือซีเรียล" autoFocus required autoComplete="off" />
        <button className="btn-primary" disabled={pending}>{pending ? '…' : 'บันทึก'}</button>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <select name="result" className="input" defaultValue="FOUND">
          <option value="FOUND">พบ – สภาพปกติ</option><option value="FOUND_DAMAGED">พบ – ชำรุด</option>
        </select>
        <div className="flex gap-1"><input id="position" name="position" className="input" placeholder="ตำแหน่งที่พบ / GPS" /><button type="button" className="btn-secondary btn-sm" onClick={gps} title="ใช้ตำแหน่งปัจจุบัน">📍</button></div>
        <input name="remark" className="input" placeholder="หมายเหตุ" />
      </div>
      <div><label className="text-xs text-slate-500">รูปถ่าย (ไม่บังคับ): </label><input type="file" name="image" accept="image/*" capture="environment" className="text-sm" /></div>
    </form>
  );
}
