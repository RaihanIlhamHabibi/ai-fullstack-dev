'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createAuthClient } from 'better-auth/react';
import { Loader2, LogIn } from 'lucide-react';
import { btn, inputClass, labelClass } from './styles';

const client = createAuthClient();

export function HrLoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError('');
    try {
      const result = await client.signIn.email({ email, password });
      if (result.error) { setError('Login gagal. Periksa kredensial atau coba lagi nanti.'); return; }
      router.replace('/hr');
      router.refresh();
    } catch {
      setError('Login gagal. Periksa kredensial atau coba lagi nanti.');
    } finally { setPending(false); }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div><label className={labelClass} htmlFor="hr-email">Email</label><input id="hr-email" type="email" autoComplete="username" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
      <div><label className={labelClass} htmlFor="hr-password">Kata sandi</label><input id="hr-password" type="password" autoComplete="current-password" className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} required maxLength={128} /></div>
      {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
      <button type="submit" className={btn.primary} disabled={pending}>{pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}{pending ? 'Memeriksa akun…' : 'Login HR'}</button>
    </form>
  );
}

export function HrSignOut() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  async function signOut() {
    setPending(true);
    try { await client.signOut(); router.replace('/hr/login'); router.refresh(); }
    finally { setPending(false); }
  }
  return <button type="button" onClick={signOut} disabled={pending} className="rounded-lg px-3 py-2 font-medium text-slate-600 hover:bg-slate-100">Keluar</button>;
}
