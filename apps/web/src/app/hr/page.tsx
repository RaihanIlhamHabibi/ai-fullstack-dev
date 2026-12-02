import Link from 'next/link';
import { Briefcase, ChevronRight, Users } from 'lucide-react';
import { CreateJobForm } from '@/components/CreateJobForm';
import { Card, EmptyState, ErrorState, PageHeading } from '@/components/ui';
import { ApiError, getJobs } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { requireHrSession } from '@/lib/hr-auth';
import type { JobListItem } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function HrJobsPage() {
  const hrSessionToken = await requireHrSession('/hr');
  let jobs: JobListItem[] = [];
  let loadError: string | null = null;

  try {
    jobs = await getJobs(hrSessionToken);
  } catch (error) {
    loadError = error instanceof ApiError ? error.message : 'Terjadi kesalahan tak terduga.';
  }

  return (
    <div>
      <PageHeading
        title="Dashboard HR"
        description="Buat lowongan, lalu pantau dan tinjau kandidat untuk setiap lowongan."
      />

      <div className="mb-8">
        <CreateJobForm />
      </div>

      {loadError ? (
        <ErrorState title="Gagal memuat daftar lowongan" message={loadError} />
      ) : (
        <>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
            Lowongan ({jobs.length})
          </h2>

          {jobs.length === 0 ? (
            <EmptyState
              title="Belum ada lowongan"
              description="Mulai dengan membuat lowongan baru beserta requirement wajib, diutamakan, opsional, atau point plus."
              icon={<Briefcase className="h-8 w-8" />}
            />
          ) : (
            <div className="grid gap-4">
              {jobs.map((job) => (
                <Link key={job.id} href={`/hr/jobs/${job.id}`} className="block">
                  <Card className="transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md">
                    <div className="flex items-start justify-between gap-4 p-5">
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-semibold text-slate-900">
                          {job.title}
                        </h3>
                        <p className="mt-1 line-clamp-2 text-sm text-slate-500">
                          {job.description}
                        </p>
                        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1.5">
                            <Briefcase className="h-3.5 w-3.5" /> {job.requirementCount} requirement
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <Users className="h-3.5 w-3.5" /> {job.candidateCount} kandidat
                          </span>
                          <span className="text-slate-400">
                            Dibuat {formatDate(job.createdAt)}
                          </span>
                        </div>
                      </div>
                      <ChevronRight className="mt-1 h-5 w-5 shrink-0 text-slate-400" />
                    </div>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
