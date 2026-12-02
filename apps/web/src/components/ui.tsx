import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import type { AnalysisStatus, CandidateStatus, RequirementType, Verdict } from '@/lib/types';
import { ANALYSIS_LABEL, STATUS_LABEL, VERDICT_LABEL, scoreTone } from '@/lib/format';

export function Card({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'rounded-xl border border-slate-200 bg-white shadow-sm',
        className,
      )}
    >
      {children}
    </div>
  );
}

const STATUS_CLASS: Record<CandidateStatus, string> = {
  new: 'bg-slate-100 text-slate-700 ring-slate-200',
  shortlisted: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  rejected: 'bg-rose-50 text-rose-700 ring-rose-200',
};

export function StatusBadge({ status }: { status: CandidateStatus }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
        STATUS_CLASS[status],
      )}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

const ANALYSIS_CLASS: Record<AnalysisStatus, string> = {
  pending: 'bg-sky-50 text-sky-700 ring-sky-200',
  success: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  failed: 'bg-rose-50 text-rose-700 ring-rose-200',
};

export function AnalysisBadge({ status }: { status: AnalysisStatus }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
        ANALYSIS_CLASS[status],
      )}
    >
      {status === 'pending' && (
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-500" />
      )}
      {ANALYSIS_LABEL[status]}
    </span>
  );
}

const VERDICT_CLASS: Record<Verdict, string> = {
  met: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  partial: 'bg-amber-50 text-amber-700 ring-amber-200',
  not_met: 'bg-rose-50 text-rose-700 ring-rose-200',
};

export function VerdictBadge({ verdict }: { verdict: Verdict | null }) {
  if (!verdict) {
    return <span className="text-xs text-slate-400">Belum dianalisis</span>;
  }
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
        VERDICT_CLASS[verdict],
      )}
    >
      {VERDICT_LABEL[verdict]}
    </span>
  );
}

const REQUIREMENT_TYPE_LABEL: Record<RequirementType, string> = {
  must: 'Wajib',
  preferred: 'Diutamakan',
  optional: 'Opsional',
  bonus: 'Point Plus',
};

const REQUIREMENT_TYPE_CLASS: Record<RequirementType, string> = {
  must: 'bg-indigo-50 text-indigo-700',
  preferred: 'bg-sky-50 text-sky-700',
  optional: 'bg-slate-100 text-slate-500',
  bonus: 'bg-amber-50 text-amber-700',
};

export function TypeBadge({ type }: { type: RequirementType }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide',
        REQUIREMENT_TYPE_CLASS[type],
      )}
    >
      {REQUIREMENT_TYPE_LABEL[type]}
    </span>
  );
}

export function ScoreBadge({ score }: { score: number | null }) {
  if (score === null || score === undefined) {
    return <span className="text-sm text-slate-400">—</span>;
  }
  const tone = scoreTone(score);
  const toneClass =
    tone === 'high'
      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
      : tone === 'mid'
        ? 'bg-amber-50 text-amber-700 ring-amber-200'
        : 'bg-rose-50 text-rose-700 ring-rose-200';

  return (
    <span
      className={cn(
        'inline-flex min-w-[3rem] items-center justify-center rounded-lg px-2 py-1 text-sm font-semibold tabular-nums ring-1 ring-inset',
        toneClass,
      )}
    >
      {score}
      <span className="ml-0.5 text-xs font-normal opacity-60">/100</span>
    </span>
  );
}

export function EmptyState({
  title,
  description,
  icon,
  action,
}: {
  title: string;
  description: string;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-slate-300 bg-white/60 px-6 py-14 text-center">
      {icon && <div className="text-slate-400">{icon}</div>}
      <p className="text-sm font-semibold text-slate-700">{title}</p>
      <p className="max-w-md text-sm text-slate-500">{description}</p>
      {action}
    </div>
  );
}

export function ErrorState({ title, message }: { title: string; message: string }) {
  return (
    <div className="rounded-xl border border-rose-200 bg-rose-50 px-5 py-4">
      <p className="text-sm font-semibold text-rose-800">{title}</p>
      <p className="mt-1 text-sm text-rose-700">{message}</p>
    </div>
  );
}

export function PageHeading({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-slate-500">{description}</p>}
      </div>
      {action}
    </div>
  );
}
