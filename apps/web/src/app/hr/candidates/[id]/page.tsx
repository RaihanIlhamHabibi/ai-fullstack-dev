import Link from 'next/link';
import {
  ArrowLeft,
  Briefcase,
  Download,
  FileText,
  GraduationCap,
  Wrench,
  AlertTriangle,
} from 'lucide-react';
import { AutoRefresh } from '@/components/AutoRefresh';
import { CandidateStatusControl } from '@/components/CandidateStatusControl';
import { ReanalyzeButton } from '@/components/ReanalyzeButton';
import {
  AnalysisBadge,
  Card,
  ErrorState,
  PageHeading,
  ScoreBadge,
  StatusBadge,
  TypeBadge,
  VerdictBadge,
} from '@/components/ui';
import { ApiError, getCandidate } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { requireHrSession } from '@/lib/hr-auth';

export const dynamic = 'force-dynamic';

export default async function CandidateDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const hrSessionToken = await requireHrSession(`/hr/candidates/${id}`);

  try {
    const candidate = await getCandidate(id, hrSessionToken);
    const profile = candidate.profile;

    return (
      <div>
        <AutoRefresh enabled={candidate.analysisStatus === 'pending'} />

        <Link
          href={`/hr/jobs/${candidate.jobId}`}
          className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-500 transition hover:text-slate-800"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali ke daftar kandidat
        </Link>

        <PageHeading
          title={candidate.name}
          description={`${candidate.email} · Melamar ${candidate.job?.title ?? '—'}`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              {candidate.hasResumeFile && (
                <a
                  href={`/api/backend/candidates/${encodeURIComponent(candidate.id)}/resume`}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  <Download className="h-4 w-4" /> Unduh CV asli
                </a>
              )}
              {candidate.analysisStatus === 'failed' && (
                <ReanalyzeButton candidateId={candidate.id} />
              )}
              <CandidateStatusControl candidateId={candidate.id} status={candidate.status} />
            </div>
          }
        />

        <div className="mb-6 flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="text-sm font-medium text-slate-500">Skor AI</span>
            <ScoreBadge score={candidate.score} />
          </div>
          <div className="h-8 w-px bg-slate-200" />
          <StatusBadge status={candidate.status} />
          <AnalysisBadge status={candidate.analysisStatus} />
          <div className="h-8 w-px bg-slate-200" />
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <FileText className="h-3.5 w-3.5" /> {candidate.resumeFileName ?? '—'}
          </span>
          <span className="text-xs text-slate-400">
            Dikirim {formatDate(candidate.createdAt)}
            {candidate.analyzedAt ? ` · Dianalisis ${formatDate(candidate.analyzedAt)}` : ''}
          </span>
        </div>

        {candidate.hasResumeFile && (
          <details className="mb-6 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <summary className="cursor-pointer px-5 py-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">
              Pratinjau CV asli
            </summary>
            <div className="border-t border-slate-100 p-3">
              <iframe
                src={`/api/backend/candidates/${encodeURIComponent(candidate.id)}/resume?disposition=inline`}
                title={`Pratinjau CV ${candidate.name}`}
                className="h-[75vh] min-h-[420px] w-full rounded-lg border border-slate-200"
                loading="lazy"
              />
              <p className="px-2 pt-2 text-xs text-slate-500">
                Jika pratinjau tidak didukung browser, gunakan tombol “Unduh CV asli”.
              </p>
            </div>
          </details>
        )}

        {candidate.analysisStatus === 'failed' && (
          <div className="mb-6 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div>
              <p className="text-sm font-semibold text-rose-800">Analisis gagal</p>
              <p className="mt-1 text-sm text-rose-700">{candidate.analysisError}</p>
              <p className="mt-2 text-xs text-rose-600">
                Percobaan: {candidate.analysisAttempts}. Gunakan tombol “Analisis ulang” untuk
                mencoba lagi.
              </p>
            </div>
          </div>
        )}

        {candidate.analysisStatus === 'pending' && (
          <p className="mb-6 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-700">
            Analisis AI sedang berjalan. Halaman ini menyegarkan otomatis.
          </p>
        )}

        {candidate.aiRejectRecommendation && (
          <div className="mb-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="text-sm font-semibold text-amber-800">
                Rekomendasi AI: pertimbangkan penolakan
              </p>
              <p className="mt-1 text-sm text-amber-700">
                {candidate.notMetMustRequirementCount} requirement Wajib tidak terpenuhi. Status
                kandidat tidak diubah otomatis; keputusan akhir tetap di HR.
              </p>
            </div>
          </div>
        )}

        {candidate.summary && (
          <Card className="mb-6 p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Ringkasan AI
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">{candidate.summary}</p>
          </Card>
        )}

        <Card className="mb-6 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
            Profil terdeteksi
          </h2>
          {profile ? (
            <div className="mt-3 grid gap-4 sm:grid-cols-3">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
                  <Briefcase className="h-3.5 w-3.5" /> Pengalaman
                </p>
                <p className="mt-1 text-sm text-slate-800">
                  {profile.years_experience !== null
                    ? `± ${profile.years_experience} tahun`
                    : 'Tidak terdeteksi'}
                </p>
              </div>
              <div>
                <p className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
                  <GraduationCap className="h-3.5 w-3.5" /> Pendidikan
                </p>
                <p className="mt-1 text-sm text-slate-800">{profile.education ?? 'Tidak terdeteksi'}</p>
              </div>
              <div>
                <p className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
                  <Wrench className="h-3.5 w-3.5" /> Skill
                </p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {profile.skills.length > 0 ? (
                    profile.skills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600"
                      >
                        {skill}
                      </span>
                    ))
                  ) : (
                    <span className="text-sm text-slate-500">Tidak terdeteksi</span>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-sm text-slate-500">Profil belum tersedia.</p>
          )}
        </Card>

        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
          Penilaian per requirement
        </h2>
        <Card className="overflow-hidden">
          <div className="hidden grid-cols-[1.4fr_80px_140px_2fr] gap-4 border-b border-slate-100 bg-slate-50 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 md:grid">
            <span>Requirement</span>
            <span>Jenis</span>
            <span>Verdict</span>
            <span>Bukti dari CV</span>
          </div>
          <div className="divide-y divide-slate-100">
            {candidate.requirements.map((req) => (
              <div
                key={req.id}
                className="grid grid-cols-1 gap-2 px-5 py-4 md:grid-cols-[1.4fr_80px_140px_2fr] md:items-start md:gap-4"
              >
                <span className="text-sm font-medium text-slate-800">{req.text}</span>
                <span>
                  <TypeBadge type={req.type} />
                </span>
                <span>
                  <VerdictBadge verdict={req.verdict} />
                </span>
                <span className="text-sm text-slate-600">
                  {req.evidence ? (
                    <span className="italic">“{req.evidence}”</span>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    );
  } catch (error) {
    return (
      <div>
        <PageHeading title="Detail kandidat" />
        <ErrorState
          title="Gagal memuat kandidat"
          message={error instanceof ApiError ? error.message : 'Terjadi kesalahan tak terduga.'}
        />
      </div>
    );
  }
}
