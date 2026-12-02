'use client';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';

/** แสดงข้อความแจ้งผลหลัง redirect (?flash=...) */
export function Flash() {
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const msg = sp.get('flash');
  if (!msg) return null;
  const close = () => {
    const next = new URLSearchParams(sp);
    next.delete('flash');
    router.replace(next.size ? `${path}?${next}` : path, { scroll: false });
  };
  return (
    <div role="status" className="no-print mb-4 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
      <span>✓ {msg}</span>
      <button onClick={close} className="text-emerald-700 hover:text-emerald-900" aria-label="ปิด">✕</button>
    </div>
  );
}
