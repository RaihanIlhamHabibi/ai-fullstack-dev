'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { LogOut, RefreshCw } from 'lucide-react';
import { Card, EmptyState, ErrorState, StatusBadge } from '@/components/ui';
import { formatDate } from '@/lib/format';
import { requestJson } from '@/lib/http';
import type { CandidateApplicationsResponse } from '@/lib/types';
import { btn } from './styles';

export function CandidateApplications() {
  const [data, setData] = useState<CandidateApplicationsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState(false);

  const loadApplications = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await requestJson<CandidateApplicationsResponse>(
        '/api/backend/candidate-auth/applications',
        { method: 'GET' },
      );
      setData(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat status lamaran.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadApplications();
  }, [loadApplications]);

  async function logout() {
    setPendingAction(true);
    setError(null);
    try {
      await requestJson('/api/backend/candidate-auth/logout', { method: 'POST' });
      window.location.assign('/candidate/login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Logout gagal.');
      setPendingAction(false);
    }
  }

  if (loading) {
    return <p className="text-sm text-slate-500">Memuat status lamaran…</p>;
  }

  if (error && !data) {
    return (
      <div className="space-y-4">
        <ErrorState title="Belum bisa memuat lamaran" message={error} />
        <Link href="/candidate/login" className={btn.primary}>
          Masuk ke akun kandidat
        </Link>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{data.candidate.name}</h2>
          <p className="text-sm text-slate-500">{data.candidate.email}</p>
        </div>
        <div className="flex gap-2">
          <button type="button" className={btn.subtle} onClick={() => void loadApplications()}>
            <RefreshCw className="h-4 w-4" /> Muat ulang
          </button>
          <button type="button" className={btn.subtle} onClick={() => void logout()} disabled={pendingAction}>
            {pendingAction ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : (
              <LogOut className="h-4 w-4" />
            )}
            Keluar
          </button>
        </div>
      </div>

      {error && <div className="mb-4"><ErrorState title="Gagal memuat ulang" message={error} /></div>}

      {data.applications.length === 0 ? (
        <EmptyState
          title="Belum ada lamaran"
          description="Lamaran yang dikirim menggunakan email akun ini akan muncul di sini."
        />
      ) : (
        <div className="space-y-3">
          {data.applications.map((application) => (
            <Card key={application.id} className="flex flex-wrap items-center justify-between gap-3 p-5">
              <div>
                <h3 className="font-semibold text-slate-900">{application.jobTitle}</h3>
                <p className="mt-1 text-xs text-slate-500">
                  Dikirim {formatDate(application.createdAt)}
                </p>
              </div>
              <StatusBadge status={application.status} />
            </Card>
          ))}
        </div>
      )}
      <p className="mt-4 text-xs text-slate-500">
        Status Shortlisted berarti lamaran dilanjutkan HR; status Ditolak berarti lamaran tidak
        dilanjutkan. Hasil dan skor AI tidak ditampilkan di akun kandidat.
      </p>
    </div>
  );
}
