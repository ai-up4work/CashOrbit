'use client';

import { useState } from 'react';
import { getSupabase, isConfigured } from '@/lib/supabase';
import { Icon } from './ui';

export default function AuthScreen() {
  const sb = getSupabase();
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  if (!isConfigured() || !sb)
    return (
      <div className="authbox">
        <span className="logo"><Icon name="flow" /></span>
        <h1>Connect your database</h1>
        <p className="muted">Add your keys to <b>.env.local</b> and restart the dev server:</p>
        <pre className="glass" style={{ padding: 12, fontSize: 12, whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
{`NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
APP_EMAIL=you@example.com
APP_PASSWORD=choose-a-strong-password`}
        </pre>
        <p className="muted">Then run <b>supabase/schema.sql</b> in the Supabase SQL editor. The README has every step.</p>
      </div>
    );

  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    try {
      const res = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: pw }) });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Could not sign in.');
      // Stored on this device and refreshed automatically until you press Sign out.
      const r = await sb.auth.setSession({ access_token: j.access_token, refresh_token: j.refresh_token });
      if (r.error) throw r.error;
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Could not sign in.');
    }
    setBusy(false);
  };

  return (
    <div className="authwrap">
      <div className="logocard"><img src="/brand/horizontal.png" alt="CashOrbit" /></div>
      <div className="welcome"><h1>Welcome back</h1><div className="muted">Sign in once. You stay signed in on this device until you log out.</div></div>
      <form className="authform" onSubmit={go}>
        <div className="fl-label">Email</div>
        <input className="tin" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        <div className="fl-label">Password</div>
        <input className="tin" type="password" autoComplete="current-password" required value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Your password" />
        <div className="err" role="alert">{msg}</div>
        <div className="btns"><button className="btn w" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button></div>
      </form>
      <div className="foot muted">Your money, always in orbit.</div>
    </div>
  );
}
