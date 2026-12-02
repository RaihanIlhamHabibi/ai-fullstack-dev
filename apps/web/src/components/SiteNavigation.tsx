'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Briefcase, ClipboardList, LayoutDashboard, LogIn } from 'lucide-react';
import { cn } from '@/lib/cn';
import { HrLogoutButton } from './HrLogoutButton';

const linkClass = (active: boolean) =>
  cn(
    'flex items-center gap-2 rounded-lg px-3 py-2 font-medium transition',
    active
      ? 'bg-indigo-50 text-indigo-700'
      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
  );

export function SiteNavigation({
  hasCandidateSession,
  hasHrSession,
}: {
  hasCandidateSession: boolean;
  hasHrSession: boolean;
}) {
  const pathname = usePathname();
  const isHr = pathname.startsWith('/hr');
  const isCandidate = pathname.startsWith('/jobs') || pathname.startsWith('/candidate');

  if (isHr) {
    return (
      <nav aria-label="Navigasi HR" className="flex items-center gap-1 text-sm">
        {hasHrSession ? (
          <>
            <Link href="/hr" className={linkClass(pathname === '/hr')}>
              <LayoutDashboard className="h-4 w-4" /> Dashboard HR
            </Link>
            <HrLogoutButton />
          </>
        ) : (
          <Link href="/hr/login" className={linkClass(pathname === '/hr/login')}>
            <LogIn className="h-4 w-4" /> Login HR
          </Link>
        )}
      </nav>
    );
  }

  if (isCandidate) {
    return (
      <nav aria-label="Navigasi kandidat" className="flex items-center gap-1 text-sm">
        <Link href="/jobs" className={linkClass(pathname.startsWith('/jobs'))}>
          <Briefcase className="h-4 w-4" /> Lowongan
        </Link>
        {!hasCandidateSession && (
          <Link
            href="/candidate/login"
            className={linkClass(pathname === '/candidate/login')}
          >
            <LogIn className="h-4 w-4" /> Login kandidat
          </Link>
        )}
        <Link
          href="/candidate/applications"
          className={linkClass(pathname === '/candidate/applications')}
        >
          <ClipboardList className="h-4 w-4" /> Status lamaran
        </Link>
      </nav>
    );
  }

  return (
    <nav aria-label="Pilih portal" className="flex items-center gap-1 text-sm">
      <Link href="/jobs" className={linkClass(false)}>
        <Briefcase className="h-4 w-4" /> Portal kandidat
      </Link>
      <Link href="/hr" className={linkClass(false)}>
        <LayoutDashboard className="h-4 w-4" /> Portal HR
      </Link>
    </nav>
  );
}
