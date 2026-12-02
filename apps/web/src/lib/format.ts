import type { AnalysisStatus, CandidateStatus, Verdict } from './types';

export const STATUS_LABEL: Record<CandidateStatus, string> = {
  new: 'Baru',
  shortlisted: 'Shortlisted',
  rejected: 'Ditolak',
};

export const ANALYSIS_LABEL: Record<AnalysisStatus, string> = {
  pending: 'Menunggu analisis',
  success: 'Analisis selesai',
  failed: 'Analisis gagal',
};

export const VERDICT_LABEL: Record<Verdict, string> = {
  met: 'Terpenuhi',
  partial: 'Sebagian',
  not_met: 'Tidak terpenuhi',
};

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function scoreTone(score: number): 'high' | 'mid' | 'low' {
  if (score >= 75) return 'high';
  if (score >= 50) return 'mid';
  return 'low';
}
