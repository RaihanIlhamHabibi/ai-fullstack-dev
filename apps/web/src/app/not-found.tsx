import Link from 'next/link';
import { btn } from '@/components/styles';

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-start gap-4 rounded-xl border border-slate-200 bg-white p-6">
      <p className="text-lg font-semibold text-slate-900">Halaman tidak ditemukan</p>
      <p className="text-sm text-slate-500">
        Alamat yang kamu tuju tidak tersedia atau sudah dipindahkan.
      </p>
      <Link href="/" className={btn.primary}>
        Kembali ke beranda
      </Link>
    </div>
  );
}
