'use client';

import { useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';
import { btn } from '@/components/styles';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto flex max-w-lg flex-col items-start gap-4 rounded-xl border border-rose-200 bg-rose-50 p-6">
      <AlertTriangle className="h-8 w-8 text-rose-600" />
      <div>
        <p className="text-base font-semibold text-rose-800">Terjadi kesalahan</p>
        <p className="mt-1 text-sm text-rose-700">
          {error.message || 'Sesuatu yang tidak terduga terjadi saat memuat halaman ini.'}
        </p>
      </div>
      <button type="button" className={btn.secondary} onClick={reset}>
        Coba lagi
      </button>
    </div>
  );
}
