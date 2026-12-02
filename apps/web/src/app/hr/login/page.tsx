import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { HrLoginForm } from '@/components/HrLoginForm';
import { PageHeading } from '@/components/ui';

function safeReturnTo(value: string | undefined): string {
  return value?.startsWith('/hr/') && value !== '/hr/login' ? value : '/hr';
}

export default async function HrLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;

  return (
    <div className="mx-auto max-w-lg">
      <Link
        href="/"
        className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-800"
      >
        <ArrowLeft className="h-4 w-4" /> Kembali
      </Link>
      <PageHeading
        title="Login HR"
        description="Masuk dengan akun HR yang dikonfigurasi untuk mengakses data kandidat."
      />
      <HrLoginForm returnTo={safeReturnTo(next)} />
    </div>
  );
}
