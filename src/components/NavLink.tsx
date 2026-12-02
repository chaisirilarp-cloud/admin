'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function NavLink({ href, icon, badge, children }: { href: string; icon: string; badge?: number; children: React.ReactNode }) {
  const path = usePathname();
  const active = href === '/' ? path === '/' : path === href || (path.startsWith(`${href}/`) && !(href === '/assets' && path === '/assets/new'));
  return (
    <Link href={href} className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition ${active ? 'bg-white/15 text-white' : 'hover:bg-white/10 hover:text-white'}`}>
      <span className="w-5 text-center opacity-80">{icon}</span>
      <span className="flex-1">{children}</span>
      {!!badge && <span className="rounded-full bg-amber-400 px-1.5 text-xs font-semibold text-amber-950">{badge}</span>}
    </Link>
  );
}
