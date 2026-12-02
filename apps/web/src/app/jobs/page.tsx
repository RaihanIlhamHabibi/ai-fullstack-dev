import Link from 'next/link';
import { Briefcase, ChevronRight, Inbox } from 'lucide-react';
import { Card, EmptyState, ErrorState, PageHeading } from '@/components/ui';
import { ApiError, getJobs } from '@/lib/api';

export const dynamic = 'force-dynamic';

export default async function CandidateJobsPage() {
  let jobs;
  try {
    jobs = await getJobs();
  } catch (error) {
    return (
      <div>
        <PageHeading title="Lowongan tersedia" />
        <ErrorState
          title="Gagal memuat lowongan"
          message={error instanceof ApiError ? error.message : 'Terjadi kesalahan tak terduga.'}
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeading
        title="Lowongan tersedia"
        description="Pilih lowongan untuk melihat detail, lalu lamar dengan mengunggah CV dalam format PDF."
      />

      {jobs.length === 0 ? (
        <EmptyState
          title="Belum ada lowongan"
          description="Saat ini belum ada lowongan yang dibuka. Silakan cek kembali nanti."
          icon={<Inbox className="h-8 w-8" />}
        />
      ) : (
        <div className="grid gap-4">
          {jobs.map((job) => (
            <Link key={job.id} href={`/jobs/${job.id}`} className="block">
              <Card className="transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md">
                <div className="flex items-start justify-between gap-4 p-5">
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-semibold text-slate-900">{job.title}</h2>
                    <p className="mt-1 line-clamp-2 text-sm text-slate-500">{job.description}</p>
                    <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-slate-500">
                      <Briefcase className="h-3.5 w-3.5" /> {job.requirementCount} requirement
                    </p>
                  </div>
                  <ChevronRight className="mt-1 h-5 w-5 shrink-0 text-slate-400" />
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
