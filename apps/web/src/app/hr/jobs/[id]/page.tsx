import Link from 'next/link';
import { ArrowLeft, Briefcase, Inbox, Users } from 'lucide-react';
import { AutoRefresh } from '@/components/AutoRefresh';
import { CandidateStatusControl } from '@/components/CandidateStatusControl';
import {
  AnalysisBadge,
  Card,
  EmptyState,
  ErrorState,
  PageHeading,
  ScoreBadge,
  StatusBadge,
  TypeBadge,
} from '@/components/ui';
import { ApiError, getJob, getJobCandidates } from '@/lib/api';
import type { CandidateStatus } from '@/lib/types';
import { cn } from '@/lib/cn';
import { requireHrSession } from '@/lib/hr-auth';

export const dynamic = 'force-dynamic';

const FILTERS: Array<{ value: CandidateStatus | 'all'; label: string }> = [
  { value: 'all', label: 'Semua' },
  { value: 'new', label: 'Baru' },
  { value: 'shortlisted', label: 'Shortlisted' },
  { value: 'rejected', label: 'Ditolak' },
];

function parseStatus(value: string | undefined): CandidateStatus | undefined {
  return value === 'new' || value === 'shortlisted' || value === 'rejected' ? value : undefined;
}

export default async function JobDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string }>;
}) {
  const { id } = await params;
  const { status: statusParam } = await searchParams;
  const status = parseStatus(statusParam);
  const hrSessionToken = await requireHrSession(`/hr/jobs/${id}`);

  try {
    const [job, candidates] = await Promise.all([
      getJob(id, hrSessionToken),
      getJobCandidates(id, status, hrSessionToken),
    ]);
    const hasPending = candidates.some((c) => c.analysisStatus === 'pending');

    return (
      <div>
        <AutoRefresh enabled={hasPending} />

        <Link
          href="/hr"
          className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-500 transition hover:text-slate-800"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali ke dashboard
        </Link>

        <PageHeading
          title={job.title}
          description={`${job.requirements.length} requirement · ${job.candidateCount ?? 0} kandidat`}
        />

        <Card className="mb-8 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Deskripsi</h2>
          <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{job.description}</p>

          {job.responsibilities && (
            <>
              <h3 className="mt-5 text-sm font-semibold uppercase tracking-wide text-slate-500">
                Tanggung jawab
              </h3>
              <p className="mt-2 whitespace-pre-line text-sm text-slate-700">
                {job.responsibilities}
              </p>
            </>
          )}

          {job.additionalConditions && (
            <>
              <h3 className="mt-5 text-sm font-semibold uppercase tracking-wide text-slate-500">
                Ketentuan tambahan
              </h3>
              <p className="mt-2 whitespace-pre-line text-sm text-slate-700">
                {job.additionalConditions}
              </p>
            </>
          )}

          {job.benefits && (
            <>
              <h3 className="mt-5 text-sm font-semibold uppercase tracking-wide text-slate-500">
                Benefit
              </h3>
              <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{job.benefits}</p>
            </>
          )}

          <h3 className="mt-5 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
            <Briefcase className="h-4 w-4" /> Requirement
          </h3>
          <ul className="mt-2 space-y-2">
            {job.requirements.map((req) => (
              <li key={req.id} className="flex items-start gap-2 text-sm text-slate-700">
                <TypeBadge type={req.type} />
                <span>{req.text}</span>
              </li>
            ))}
          </ul>
        </Card>

        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
            <Users className="h-4 w-4" /> Kandidat
          </h2>
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
            {FILTERS.map((filter) => {
              const active = (filter.value === 'all' && !status) || filter.value === status;
              const href =
                filter.value === 'all'
                  ? `/hr/jobs/${id}`
                  : `/hr/jobs/${id}?status=${filter.value}`;
              return (
                <Link
                  key={filter.value}
                  href={href}
                  className={cn(
                    'rounded-md px-3 py-1.5 text-xs font-medium transition',
                    active ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100',
                  )}
                >
                  {filter.label}
                </Link>
              );
            })}
          </div>
        </div>

        {hasPending && (
          <p className="mb-3 text-xs text-sky-600">
            Sebagian kandidat masih dianalisis. Halaman ini menyegarkan otomatis.
          </p>
        )}

        {candidates.length === 0 ? (
          <EmptyState
            title="Belum ada kandidat"
            description={
              status
                ? 'Tidak ada kandidat dengan status ini. Coba pilih filter lain.'
                : 'Kandidat akan muncul di sini setelah mereka melamar melalui antarmuka kandidat.'
            }
            icon={<Inbox className="h-8 w-8" />}
          />
        ) : (
          <Card className="divide-y divide-slate-100">
            {candidates.map((candidate, index) => (
              <div
                key={candidate.id}
                className="flex flex-wrap items-center justify-between gap-4 p-4"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-500">
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <Link
                      href={`/hr/candidates/${candidate.id}`}
                      className="truncate text-sm font-semibold text-slate-900 hover:text-indigo-600"
                    >
                      {candidate.name}
                    </Link>
                    <p className="truncate text-xs text-slate-500">{candidate.email}</p>
                    {candidate.aiRejectRecommendation && (
                      <p className="mt-1 text-xs font-medium text-amber-700">
                        Rekomendasi AI: pertimbangkan penolakan
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex flex-col items-center gap-1">
                    <ScoreBadge score={candidate.score} />
                    <AnalysisBadge status={candidate.analysisStatus} />
                  </div>
                  <StatusBadge status={candidate.status} />
                  <CandidateStatusControl candidateId={candidate.id} status={candidate.status} />
                  <Link
                    href={`/hr/candidates/${candidate.id}`}
                    className="text-sm font-medium text-indigo-600 transition hover:text-indigo-500"
                  >
                    Tinjau →
                  </Link>
                </div>
              </div>
            ))}
          </Card>
        )}
      </div>
    );
  } catch (error) {
    return (
      <div>
        <PageHeading title="Lowongan" />
        <ErrorState
          title="Gagal memuat lowongan"
          message={error instanceof ApiError ? error.message : 'Terjadi kesalahan tak terduga.'}
        />
        <Link
          href="/hr"
          className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali ke dashboard
        </Link>
      </div>
    );
  }
}
