import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import { SiteNavigation } from '@/components/SiteNavigation';
import './globals.css';

export const metadata: Metadata = {
  title: 'ATS AI — Applicant Tracking System',
  description:
    'Sistem ATS sederhana dengan penilaian CV otomatis berbasis AI untuk sisi HR dan sisi kandidat.',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const hasCandidateSession = Boolean(cookieStore.get('ats_candidate_session')?.value);
  const hasHrSession = Boolean(cookieStore.get('ats_hr_session')?.value);

  return (
    <html lang="id">
      <body className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/80 backdrop-blur">
          <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4">
            <Link href="/" className="flex items-center gap-2 font-semibold text-slate-900">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
                <Sparkles className="h-4 w-4" />
              </span>
              ATS AI
            </Link>
            <SiteNavigation
              hasCandidateSession={hasCandidateSession}
              hasHrSession={hasHrSession}
            />
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>

        <footer className="border-t border-slate-200 bg-white">
          <div className="mx-auto w-full max-w-6xl px-4 py-6 text-xs text-slate-400">
            ATS AI · Technical Test Fullstack Developer Intern · Next.js + Hono + Drizzle
          </div>
        </footer>
      </body>
    </html>
  );
}
