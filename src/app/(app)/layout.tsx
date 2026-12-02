import Link from 'next/link';
import { requirePage } from '@/server/session';
import { logoutAction } from '@/actions/auth';
import { myInbox } from '@/server/services/approvals';
import type { PermissionCode } from '@/lib/permissions';
import { NavLink } from '@/components/NavLink';
import { Flash } from '@/components/Flash';
import { Suspense } from 'react';

const NAV: { section: string; items: { href: string; label: string; icon: string; perm?: PermissionCode }[] }[] = [
  { section: 'ภาพรวม', items: [
    { href: '/', label: 'แดชบอร์ด', icon: '▦' },
    { href: '/approvals', label: 'รออนุมัติ', icon: '✓', perm: 'approval.act' },
  ] },
  { section: 'สินทรัพย์', items: [
    { href: '/assets', label: 'ทะเบียนสินทรัพย์', icon: '☰', perm: 'asset.view' },
    { href: '/assets/new', label: 'บันทึกสินทรัพย์ใหม่', icon: '+', perm: 'asset.create' },
    { href: '/transfers', label: 'โอนย้ายสินทรัพย์', icon: '⇄', perm: 'transfer.view' },
    { href: '/movements', label: 'รายการเคลื่อนไหว', icon: '↕', perm: 'asset.view' },
    { href: '/disposals', label: 'จำหน่าย/ตัดบัญชี', icon: '⊘', perm: 'disposal.view' },
    { href: '/counts', label: 'นับสินทรัพย์/กระทบยอด', icon: '#', perm: 'count.view' },
  ] },
  { section: 'วิเคราะห์', items: [
    { href: '/reports', label: 'รายงาน', icon: '▤', perm: 'report.view' },
    { href: '/audit', label: 'ประวัติการทำงาน', icon: '⏱', perm: 'audit.view' },
  ] },
  { section: 'ผู้ดูแลระบบ', items: [
    { href: '/admin/users', label: 'ผู้ใช้งาน', icon: '👤', perm: 'user.manage' },
    { href: '/admin/roles', label: 'บทบาทและสิทธิ์', icon: '🔑', perm: 'user.manage' },
    { href: '/settings', label: 'ตั้งค่าระบบ', icon: '⚙', perm: 'master.manage' },
  ] },
];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const actor = await requirePage();
  const inbox = await myInbox(actor);
  const canSee = (p?: PermissionCode) => !p || actor.permissions.includes(p) || (p === 'master.manage' && actor.permissions.includes('settings.manage'));
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col overflow-y-auto bg-brand-900 text-brand-100 md:flex">
        <Link href="/" className="flex items-center gap-2 px-5 py-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-500 font-bold text-white">FA</span>
          <span className="leading-tight"><span className="block font-semibold text-white">FAMS</span><span className="text-xs text-brand-100/70">สินทรัพย์ถาวร</span></span>
        </Link>
        <nav className="flex-1 space-y-5 px-3 pb-6">
          {NAV.map((g) => {
            const items = g.items.filter((i) => canSee(i.perm));
            if (!items.length) return null;
            return (
              <div key={g.section}>
                <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-brand-100/50">{g.section}</div>
                {items.map((i) => (
                  <NavLink key={i.href} href={i.href} icon={i.icon} badge={i.href === '/approvals' ? inbox.length : undefined}>{i.label}</NavLink>
                ))}
              </div>
            );
          })}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 py-2.5 backdrop-blur md:px-6">
          <details className="md:hidden">
            <summary className="btn-secondary btn-sm cursor-pointer list-none">☰ เมนู</summary>
            <div className="absolute left-2 right-2 mt-2 grid grid-cols-2 gap-1 rounded-xl border bg-white p-2 shadow-lg">
              {NAV.flatMap((g) => g.items).filter((i) => canSee(i.perm)).map((i) => <Link key={i.href} href={i.href} className="rounded px-2 py-1.5 text-sm hover:bg-slate-100">{i.label}</Link>)}
            </div>
          </details>
          <div className="hidden text-sm text-slate-500 md:block">{inbox.length > 0 && <Link href="/approvals" className="link">มีเอกสารรออนุมัติ {inbox.length} รายการ</Link>}</div>
          <div className="flex items-center gap-3">
            <Link href="/profile" className="text-right leading-tight">
              <div className="text-sm font-medium text-slate-900">{actor.fullName}</div>
              <div className="text-xs text-slate-500">{actor.roleName}</div>
            </Link>
            <form action={logoutAction}><button className="btn-secondary btn-sm">ออกจากระบบ</button></form>
          </div>
        </header>
        <main className="flex-1 p-4 md:p-6"><Suspense><Flash /></Suspense>{children}</main>
      </div>
    </div>
  );
}
