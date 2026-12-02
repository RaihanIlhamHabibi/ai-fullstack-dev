'use client';

import { useRef, useState } from 'react';
import { CheckCircle2, Loader2, Upload } from 'lucide-react';
import { requestJson } from '@/lib/http';
import { btn, inputClass, labelClass } from './styles';

const MAX_BYTES = 5 * 1024 * 1024;

export function ApplyForm({
  jobId,
  jobTitle,
  candidate,
}: {
  jobId: string;
  jobTitle: string;
  candidate: { name: string; email: string };
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(candidate.name);
  const [email, setEmail] = useState(candidate.email);
  const [fileName, setFileName] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  function onFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    setError(null);
    if (!file) {
      setFileName(null);
      return;
    }
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setError('Hanya file PDF yang diterima. Silakan pilih file .pdf.');
      setFileName(null);
      event.target.value = '';
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('Ukuran file melebihi batas 5MB.');
      setFileName(null);
      event.target.value = '';
      return;
    }
    setFileName(file.name);
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const file = fileRef.current?.files?.[0];
    if (!file) {
      setError('Silakan pilih file CV dalam format PDF.');
      return;
    }

    const data = new FormData();
    data.set('name', name.trim());
    data.set('email', email.trim());
    data.set('resume', file);

    setPending(true);
    try {
      await requestJson(`/api/backend/jobs/${jobId}/apply`, { method: 'POST', body: data });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim lamaran.');
    } finally {
      setPending(false);
    }
  }

  if (done) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-6">
        <CheckCircle2 className="h-8 w-8 text-emerald-600" />
        <div>
          <p className="text-base font-semibold text-emerald-800">Lamaran berhasil dikirim</p>
          <p className="mt-1 text-sm text-emerald-700">
            Terima kasih sudah melamar posisi <strong>{jobTitle}</strong>. Tim HR akan meninjau
            lamaranmu dan menghubungimu jika cocok. Hasil penilaian AI hanya dilihat oleh HR.
          </p>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="mb-4 text-base font-semibold text-slate-900">Lamar posisi ini</h2>

      <div className="space-y-4">
        <div>
          <label className={labelClass} htmlFor="applicant-name">
            Nama lengkap
          </label>
          <input
            id="applicant-name"
            className={inputClass}
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            minLength={2}
            maxLength={120}
            disabled
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="applicant-email">
            Email
          </label>
          <input
            id="applicant-email"
            type="email"
            className={inputClass}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            disabled
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="applicant-cv">
            CV (PDF)
          </label>
          <label
            htmlFor="applicant-cv"
            className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-sm text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50/40"
          >
            <Upload className="h-5 w-5 text-slate-400" />
            <span>{fileName ?? 'Pilih file PDF…'}</span>
          </label>
          <input
            id="applicant-cv"
            ref={fileRef}
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            onChange={onFileChange}
          />
          <p className="mt-1.5 text-xs text-slate-400">
            Hanya PDF berbasis teks (bukan hasil scan), maksimal 5MB.
          </p>
        </div>
      </div>

      {error && <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}

      <button type="submit" className={`${btn.primary} mt-5`} disabled={pending}>
        {pending && <Loader2 className="h-4 w-4 animate-spin" />}
        {pending ? 'Mengirim…' : 'Kirim lamaran'}
      </button>
    </form>
  );
}
