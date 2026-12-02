import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { CandidateLoginForm } from '@/components/CandidateLoginForm';
import { PageHeading } from '@/components/ui';

function safeReturnTo(value: string | undefined): string {
  return value === '/candidate/applications' || value?.startsWith('/jobs/')
    ? value
    : '/candidate/applications';
}

export default async function CandidateLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;

  return (
    <div className="mx-auto max-w-lg">
      <Link
        href="/jobs"
        className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-800"
      >
        <ArrowLeft className="h-4 w-4" /> Kembali ke lowongan
      </Link>
      <PageHeading
        title="Login kandidat"
        description="Masuk dengan akun kandidat untuk membuka lowongan dan melihat status lamaran."
      />
      <CandidateLoginForm returnTo={safeReturnTo(next)} />
    </div>
  );
}
