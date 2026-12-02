'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, RefreshCw } from 'lucide-react';
import { requestJson } from '@/lib/http';
import { btn } from './styles';

export function ReanalyzeButton({ candidateId }: { candidateId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reanalyze() {
    setError(null);
    setPending(true);
    try {
      await requestJson(`/api/backend/candidates/${candidateId}/reanalyze`, { method: 'POST' });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menjalankan analisis ulang.');
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" className={btn.secondary} onClick={reanalyze} disabled={pending}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
        {pending ? 'Menjalankan…' : 'Analisis ulang'}
      </button>
      {error && <span className="text-xs text-rose-600">{error}</span>}
    </div>
  );
}
