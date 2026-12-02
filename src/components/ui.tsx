import Link from 'next/link';
import type { AssetStatus, DocStatus } from '@prisma/client';
import { ASSET_STATUS, DOC_STATUS } from '@/lib/labels';

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, actions, children, className = '', bodyClass = 'card-body' }: { title?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string; bodyClass?: string }) {
  return (
    <section className={`card ${className}`}>
      {title && (
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <h2>{title}</h2>
          {actions}
        </div>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

export const Badge = ({ className, children }: { className: string; children: React.ReactNode }) => <span className={`badge ${className}`}>{children}</span>;
export const AssetStatusBadge = ({ s }: { s: AssetStatus }) => <Badge className={ASSET_STATUS[s].color}>{ASSET_STATUS[s].label}</Badge>;
export const DocStatusBadge = ({ s }: { s: DocStatus }) => <Badge className={DOC_STATUS[s].color}>{DOC_STATUS[s].label}</Badge>;

export function Stat({ label, value, hint, tone = 'slate' }: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: 'slate' | 'brand' | 'amber' | 'emerald' | 'rose' }) {
  const tones = { slate: 'text-slate-900', brand: 'text-brand-700', amber: 'text-amber-700', emerald: 'text-emerald-700', rose: 'text-rose-700' };
  return (
    <div className="card card-body">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`mt-1 text-2xl font-semibold tabular-nums ${tones[tone]}`}>{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </div>
  );
}

export function KeyVal({ items, cols = 3 }: { items: [string, React.ReactNode][]; cols?: 2 | 3 | 4 }) {
  const c = { 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-2 lg:grid-cols-3', 4: 'sm:grid-cols-2 lg:grid-cols-4' }[cols];
  return (
    <dl className={`grid grid-cols-1 gap-x-6 gap-y-3 ${c}`}>
      {items.map(([k, v]) => (
        <div key={k}>
          <dt className="text-xs text-slate-500">{k}</dt>
          <dd className="mt-0.5 text-sm text-slate-900">{v ?? '-'}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Empty({ children = 'ไม่พบข้อมูล' }: { children?: React.ReactNode }) {
  return <div className="py-10 text-center text-sm text-slate-500">{children}</div>;
}

export function Pagination({ page, pageSize, total, params }: { page: number; pageSize: number; total: number; params: Record<string, string | undefined> }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (p: number) => {
    const sp = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]);
    sp.set('page', String(p));
    return `?${sp.toString()}`;
  };
  return (
    <div className="no-print flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm text-slate-600">
      <span>ทั้งหมด {total.toLocaleString('th-TH')} รายการ · หน้า {page}/{pages}</span>
      <div className="flex gap-2">
        {page > 1 ? <Link className="btn-secondary btn-sm" href={href(page - 1)}>← ก่อนหน้า</Link> : <span className="btn-secondary btn-sm opacity-40">← ก่อนหน้า</span>}
        {page < pages ? <Link className="btn-secondary btn-sm" href={href(page + 1)}>ถัดไป →</Link> : <span className="btn-secondary btn-sm opacity-40">ถัดไป →</span>}
      </div>
    </div>
  );
}

type Opt = { id: number | string; code?: string; name?: string; fullName?: string; label?: string };
export function Select({ name, label, options, defaultValue, required, placeholder = '— ทั้งหมด —', className = '' }: { name: string; label?: string; options: Opt[]; defaultValue?: string | number | null; required?: boolean; placeholder?: string | false; className?: string }) {
  return (
    <div className={className}>
      {label && <label className="label" htmlFor={name}>{label}{required && <span className="text-rose-500"> *</span>}</label>}
      <select id={name} name={name} className="input" defaultValue={defaultValue ?? ''} required={required}>
        {placeholder !== false && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.id} value={o.id}>{o.label ?? (o.code ? `${o.code} - ${o.name}` : o.fullName ?? o.name)}</option>
        ))}
      </select>
    </div>
  );
}

export function Field({ label, name, type = 'text', defaultValue, required, className = '', ...rest }: { label: string; name: string; type?: string; defaultValue?: string | number | null; required?: boolean; className?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'defaultValue'>) {
  return (
    <div className={className}>
      <label className="label" htmlFor={name}>{label}{required && <span className="text-rose-500"> *</span>}</label>
      <input id={name} name={name} type={type} className="input" defaultValue={defaultValue ?? ''} required={required} {...rest} />
    </div>
  );
}

export function TextArea({ label, name, defaultValue, required, rows = 3, className = '' }: { label: string; name: string; defaultValue?: string | null; required?: boolean; rows?: number; className?: string }) {
  return (
    <div className={className}>
      <label className="label" htmlFor={name}>{label}{required && <span className="text-rose-500"> *</span>}</label>
      <textarea id={name} name={name} rows={rows} className="input" defaultValue={defaultValue ?? ''} required={required} />
    </div>
  );
}

/** แถบตัวกรองแบบ GET (เก็บค่าใน URL — แชร์/บุ๊กมาร์กได้) */
export function FilterBar({ children, action }: { children: React.ReactNode; action?: string }) {
  return (
    <form method="get" action={action} className="no-print card card-body mb-4 grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-6">
      {children}
      <div className="flex gap-2">
        <button className="btn-primary" type="submit">ค้นหา</button>
        <a className="btn-secondary" href={action ?? '?'}>ล้าง</a>
      </div>
    </form>
  );
}

export function HBar({ rows, valueLabel }: { rows: { label: string; value: number; sub?: string }[]; valueLabel?: (v: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="mb-1 flex justify-between gap-3 text-sm">
            <span className="truncate text-slate-700">{r.label}</span>
            <span className="whitespace-nowrap tabular-nums text-slate-500">{valueLabel ? valueLabel(r.value) : r.value}{r.sub ? ` · ${r.sub}` : ''}</span>
          </div>
          <div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-brand-500" style={{ width: `${(r.value / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}
