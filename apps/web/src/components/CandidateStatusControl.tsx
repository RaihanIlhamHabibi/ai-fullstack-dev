'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Loader2, RotateCcw, X } from 'lucide-react';
import type { CandidateStatus } from '@/lib/types';
import { requestJson } from '@/lib/http';
import { btn } from './styles';

export function CandidateStatusControl({
  candidateId,
  status,
}: {
  candidateId: string;
  status: CandidateStatus;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<CandidateStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isShortlisted = status === 'shortlisted';
  const isRejected = status === 'rejected';

  async function change(next: CandidateStatus) {
    setError(null);
    setPending(next);
    try {
      await requestJson(`/api/backend/candidates/${candidateId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: next }),
      });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah status.');
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={btn.success}
          onClick={() => change('shortlisted')}
          disabled={pending !== null || isShortlisted}
          title={isShortlisted ? 'Kandidat ini sudah masuk shortlist. Gunakan Reset untuk mengubahnya.' : undefined}
        >
          {pending === 'shortlisted' ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Check className="h-4 w-4" />
          )}
          {isShortlisted ? 'Sudah Shortlisted' : 'Shortlist'}
        </button>
        <button
          type="button"
          className={btn.danger}
          onClick={() => change('rejected')}
          disabled={pending !== null || isRejected}
          title={isRejected ? 'Kandidat ini sudah ditolak. Gunakan Reset untuk mengubahnya.' : undefined}
        >
          {pending === 'rejected' ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <X className="h-4 w-4" />
          )}
          {isRejected ? 'Sudah ditolak' : 'Tolak'}
        </button>
        {status !== 'new' && (
          <button
            type="button"
            className={btn.subtle}
            onClick={() => change('new')}
            disabled={pending !== null}
          >
            {pending === 'new' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RotateCcw className="h-4 w-4" />
            )}
            Reset
          </button>
        )}
      </div>
      {error && <span className="text-xs text-rose-600">{error}</span>}
    </div>
  );
}
