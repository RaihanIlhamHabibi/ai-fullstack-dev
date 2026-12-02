import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ArrowLeft, ListChecks } from 'lucide-react';
import { ApplyForm } from '@/components/ApplyForm';
import { Card, ErrorState, PageHeading, TypeBadge } from '@/components/ui';
import { ApiError, getCandidateAccount, getJob } from '@/lib/api';

export const dynamic = 'force-dynamic';

export default async function CandidateJobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const loginUrl = `/candidate/login?next=${encodeURIComponent(`/jobs/${id}`)}`;
  const token = (await cookies()).get('ats_candidate_session')?.value;

  if (!token) redirect(loginUrl);

  let candidateAccount: { email: string; name: string };
  try {
    candidateAccount = await getCandidateAccount(token);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect(loginUrl);
    return (
      <div>
        <PageHeading title="Detail lowongan" />
        <ErrorState
          title="Gagal memeriksa login"
          message={error instanceof ApiError ? error.message : 'Terjadi kesalahan tak terduga.'}
        />
      </div>
    );
  }

  try {
    const job = await getJob(id);

    return (
      <div>
        <Link
          href="/jobs"
          className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-500 transition hover:text-slate-800"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali ke daftar lowongan
        </Link>

        <PageHeading title={job.title} />

        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <div className="space-y-6">
            <Card className="p-5">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                Deskripsi
              </h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                {job.description}
              </p>
            </Card>

            {job.responsibilities && (
              <Card className="p-5">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                  Tanggung jawab
                </h2>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                  {job.responsibilities}
                </p>
              </Card>
            )}

            {job.additionalConditions && (
              <Card className="p-5">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                  Ketentuan tambahan
                </h2>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                  {job.additionalConditions}
                </p>
              </Card>
            )}

            {job.benefits && (
              <Card className="p-5">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                  Benefit
                </h2>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                  {job.benefits}
                </p>
              </Card>
            )}

            <Card className="p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
                <ListChecks className="h-4 w-4" /> Requirement
              </h2>
              <ul className="mt-3 space-y-2.5">
                {job.requirements.map((req) => (
                  <li key={req.id} className="flex items-start gap-2 text-sm text-slate-700">
                    <TypeBadge type={req.type} />
                    <span>{req.text}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>

          <div>
            <ApplyForm
              jobId={job.id}
              jobTitle={job.title}
              candidate={candidateAccount}
            />
          </div>
        </div>
      </div>
    );
  } catch (error) {
    return (
      <div>
        <PageHeading title="Detail lowongan" />
        <ErrorState
          title="Gagal memuat lowongan"
          message={error instanceof ApiError ? error.message : 'Terjadi kesalahan tak terduga.'}
        />
        <Link
          href="/jobs"
          className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali ke daftar lowongan
        </Link>
      </div>
    );
  }
}
