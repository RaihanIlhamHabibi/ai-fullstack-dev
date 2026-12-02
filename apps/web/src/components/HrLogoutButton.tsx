'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, LogOut } from 'lucide-react';
import { requestJson } from '@/lib/http';

export function HrLogoutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function logout() {
    setError(null);
    setPending(true);
    try {
      await requestJson('/api/backend/hr-auth/logout', { method: 'POST' });
      router.replace('/hr/login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal keluar dari akun HR.');
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col items-end">
      <button
        type="button"
        onClick={logout}
        disabled={pending}
        className="flex items-center gap-2 rounded-lg px-3 py-2 font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-60"
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
        Keluar
      </button>
      {error && <span className="text-xs text-rose-600">{error}</span>}
    </div>
  );
}
