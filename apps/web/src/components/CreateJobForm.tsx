'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { requestJson } from '@/lib/http';
import type { RequirementType } from '@/lib/types';
import { btn, inputClass, labelClass } from './styles';

interface Draft {
  text: string;
  type: RequirementType;
}

export function CreateJobForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [responsibilities, setResponsibilities] = useState('');
  const [additionalConditions, setAdditionalConditions] = useState('');
  const [benefits, setBenefits] = useState('');
  const [requirements, setRequirements] = useState<Draft[]>([{ text: '', type: 'must' }]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function updateRequirement(index: number, patch: Partial<Draft>) {
    setRequirements((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    const clean = requirements
      .map((r) => ({ text: r.text.trim(), type: r.type }))
      .filter((r) => r.text.length >= 3);

    if (clean.length === 0) {
      setError('Isi minimal satu requirement (paling sedikit 3 karakter).');
      return;
    }

    setPending(true);
    try {
      const job = await requestJson<{ title: string }>('/api/backend/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          responsibilities: responsibilities.trim() || null,
          additionalConditions: additionalConditions.trim() || null,
          benefits: benefits.trim() || null,
          requirements: clean,
        }),
      });
      setSuccess(`Lowongan "${job.title}" berhasil dibuat.`);
      setTitle('');
      setDescription('');
      setResponsibilities('');
      setAdditionalConditions('');
      setBenefits('');
      setRequirements([{ text: '', type: 'must' }]);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat lowongan.');
    } finally {
      setPending(false);
    }
  }

  if (!open) {
    return (
      <div className="flex items-center gap-3">
        <button type="button" className={btn.primary} onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" /> Buat lowongan baru
        </button>
        {success && <span className="text-sm text-emerald-600">{success}</span>}
      </div>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-base font-semibold text-slate-900">Lowongan baru</h2>
        <button type="button" className={btn.subtle} onClick={() => setOpen(false)} disabled={pending}>
          Tutup
        </button>
      </div>

      <div className="space-y-4">
        <div>
          <label className={labelClass} htmlFor="job-title">
            Judul posisi
          </label>
          <input
            id="job-title"
            className={inputClass}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="mis. Frontend Developer (React/Next.js)"
            required
            minLength={3}
            maxLength={200}
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="job-description">
            Deskripsi
          </label>
          <textarea
            id="job-description"
            className={`${inputClass} min-h-28`}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ringkasan peran, tanggung jawab, dan konteks tim."
            required
            minLength={10}
            maxLength={5000}
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="job-responsibilities">
            Tanggung jawab (opsional)
          </label>
          <textarea
            id="job-responsibilities"
            className={`${inputClass} min-h-24`}
            value={responsibilities}
            onChange={(e) => setResponsibilities(e.target.value)}
            placeholder="Tuliskan tugas dan tanggung jawab utama posisi ini."
            maxLength={5000}
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="job-additional-conditions">
            Ketentuan tambahan (opsional)
          </label>
          <textarea
            id="job-additional-conditions"
            className={`${inputClass} min-h-24`}
            value={additionalConditions}
            onChange={(e) => setAdditionalConditions(e.target.value)}
            placeholder="Misalnya lokasi kerja, jam kerja, atau ketentuan khusus."
            maxLength={3000}
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="job-benefits">
            Benefit (opsional)
          </label>
          <textarea
            id="job-benefits"
            className={`${inputClass} min-h-24`}
            value={benefits}
            onChange={(e) => setBenefits(e.target.value)}
            placeholder="Misalnya asuransi, tunjangan, atau kebijakan kerja fleksibel."
            maxLength={3000}
          />
        </div>

        <div>
          <span className={labelClass}>Requirement</span>
          <div className="space-y-2">
            {requirements.map((row, index) => (
              <div key={index} className="flex items-start gap-2">
                <input
                  className={inputClass}
                  value={row.text}
                  onChange={(e) => updateRequirement(index, { text: e.target.value })}
                  placeholder={`Requirement #${index + 1}`}
                  maxLength={500}
                />
                <select
                  className={`${inputClass} w-32`}
                  value={row.type}
                  onChange={(e) =>
                    updateRequirement(index, { type: e.target.value as Draft['type'] })
                  }
                >
                  <option value="must">Wajib</option>
                  <option value="optional">Opsional</option>
                  <option value="bonus">Point Plus</option>
                </select>
                <button
                  type="button"
                  className={`${btn.subtle} shrink-0`}
                  onClick={() => setRequirements((rows) => rows.filter((_, i) => i !== index))}
                  disabled={requirements.length <= 1}
                  aria-label="Hapus requirement"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            className={`${btn.subtle} mt-2`}
            onClick={() => setRequirements((rows) => [...rows, { text: '', type: 'optional' }])}
          >
            <Plus className="h-4 w-4" /> Tambah requirement
          </button>
        </div>
      </div>

      {error && (
        <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
      )}
      {success && (
        <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{success}</p>
      )}

      <div className="mt-5 flex items-center gap-3">
        <button type="submit" className={btn.primary} disabled={pending}>
          {pending && <Loader2 className="h-4 w-4 animate-spin" />}
          {pending ? 'Menyimpan…' : 'Simpan lowongan'}
        </button>
      </div>
    </form>
  );
}
