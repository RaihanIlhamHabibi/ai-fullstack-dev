import Link from 'next/link';
import { Briefcase, LayoutDashboard } from 'lucide-react';

export default function HomePage() {
  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-10 text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
          Applicant Tracking System dengan penilaian CV berbasis AI
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-base text-slate-500">
          Kandidat mengunggah CV (PDF), backend mengekstrak teks lalu menilai kecocokan terhadap
          requirement lowongan menggunakan LLM. HR meninjau skor, ringkasan, dan bukti per
          requirement.
        </p>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <Link
          href="/jobs"
          className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <Briefcase className="h-5 w-5" />
          </span>
          <h2 className="mt-4 text-lg font-semibold text-slate-900">Antarmuka Kandidat</h2>
          <p className="mt-1.5 text-sm text-slate-500">
            Lihat daftar lowongan, baca detailnya, lalu lamar dengan mengunggah CV dalam format PDF.
          </p>
          <span className="mt-4 inline-block text-sm font-medium text-indigo-600 group-hover:text-indigo-500">
            Lihat lowongan →
          </span>
        </Link>

        <Link
          href="/hr"
          className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <LayoutDashboard className="h-5 w-5" />
          </span>
          <h2 className="mt-4 text-lg font-semibold text-slate-900">Antarmuka HR</h2>
          <p className="mt-1.5 text-sm text-slate-500">
            Buat lowongan, pantau kandidat per lowongan (terurut skor), tinjau hasil analisis, dan
            ubah status.
          </p>
          <span className="mt-4 inline-block text-sm font-medium text-indigo-600 group-hover:text-indigo-500">
            Buka dashboard HR →
          </span>
        </Link>
      </div>
    </div>
  );
}
