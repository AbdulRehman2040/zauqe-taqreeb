import { useState, type FormEvent } from 'react';
import { api, errText } from './lib';

type Mode = 'login' | 'forgot' | 'reset';

export default function AuthForm({ mode, next = '/admin', token = '' }: { mode: Mode; next?: string; token?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [show, setShow] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setError('');
    try {
      if (mode === 'login') {
        const r = await api<{ next: string }>('/api/admin/auth/login', { body: { email: f.get('email'), password: f.get('password'), next } });
        location.href = r.next || '/admin';
        return;
      }
      if (mode === 'forgot') {
        const r = await api<{ message: string }>('/api/admin/auth/forgot', { body: { email: f.get('email') } });
        setDone(r.message || 'If that email belongs to an admin account, a reset link is on its way.');
      } else {
        if (f.get('password') !== f.get('confirm')) throw new Error('The two passwords do not match.');
        await api('/api/admin/auth/reset', { body: { token, password: f.get('password') } });
        setDone('Your password has been changed. You can sign in now.');
      }
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  const titles: Record<Mode, string> = { login: 'Sign in', forgot: 'Reset your password', reset: 'Choose a new password' };
  return (
    <div className="w-full max-w-sm">
      <div className="mb-6 text-center">
        <img src="/brand/logo-crest-192.webp" alt="Zauq-e-Taqreeb" width="84" height="84" className="mx-auto" />
        <p className="mt-3 text-[0.68rem] font-semibold uppercase tracking-[0.26em] text-gold/80">Admin panel</p>
      </div>
      <div className="rounded-lg bg-white p-6 shadow-2xl sm:p-7">
        <h1 className="font-display text-2xl font-semibold text-ink">{titles[mode]}</h1>
        {done ? (
          <div className="mt-4 space-y-4 text-sm">
            <p className="rounded bg-emerald-50 px-3 py-2.5 text-emerald-900" role="status">{done}</p>
            <a className="adm-btn-dark w-full" href="/admin/login">Back to sign in</a>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-5 space-y-4" noValidate>
            {mode !== 'reset' && (
              <label className="block">
                <span className="adm-label">Email</span>
                <input className="adm-input" type="email" name="email" autoComplete="username" required autoFocus />
              </label>
            )}
            {mode === 'forgot' && <p className="text-sm text-stone">Enter your admin email and we will send you a link to set a new password. The link works for 30 minutes.</p>}
            {mode !== 'forgot' && (
              <label className="block">
                <span className="adm-label">{mode === 'reset' ? 'New password' : 'Password'}</span>
                <input className="adm-input" type={show ? 'text' : 'password'} name="password" autoComplete={mode === 'reset' ? 'new-password' : 'current-password'} required minLength={mode === 'reset' ? 10 : 1} />
              </label>
            )}
            {mode === 'reset' && (
              <>
                <label className="block">
                  <span className="adm-label">Repeat new password</span>
                  <input className="adm-input" type={show ? 'text' : 'password'} name="confirm" autoComplete="new-password" required />
                </label>
                <p className="text-xs text-stone">At least 10 characters, with letters and numbers.</p>
              </>
            )}
            {mode !== 'forgot' && (
              <label className="flex items-center gap-2 text-sm text-stone">
                <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show password
              </label>
            )}
            {error && <p className="rounded bg-red-50 px-3 py-2.5 text-sm text-red-900" role="alert">{error}</p>}
            <button className="adm-btn-dark min-h-11 w-full" disabled={busy}>
              {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : mode === 'forgot' ? 'Send reset link' : 'Save new password'}
            </button>
            {mode === 'login' ? (
              <a href="/admin/forgot-password" className="block text-center text-sm text-stone underline-offset-4 hover:text-ink hover:underline">Forgot your password?</a>
            ) : (
              <a href="/admin/login" className="block text-center text-sm text-stone underline-offset-4 hover:text-ink hover:underline">Back to sign in</a>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
