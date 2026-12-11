import { createClient } from '@supabase/supabase-js';
import { timingSafeEqual } from 'crypto';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * The only login. The email and password live in server-only env vars (APP_EMAIL, APP_PASSWORD),
 * so they are never shipped to the browser. When they match, the server signs in to Supabase as
 * that same user and hands the session to the browser, which keeps it until you log out.
 */
const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

let fails = 0;
let lockUntil = 0;

export async function POST(req: Request) {
  const email = process.env.APP_EMAIL;
  const password = process.env.APP_PASSWORD;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!email || !password || !url || !key) return NextResponse.json({ error: 'Login is not configured. Set APP_EMAIL and APP_PASSWORD.' }, { status: 500 });
  if (Date.now() < lockUntil) return NextResponse.json({ error: 'Too many attempts. Try again in a minute.' }, { status: 429 });

  let body: { email?: string; password?: string } = {};
  try { body = await req.json(); } catch {}
  const ok = same((body.email ?? '').trim().toLowerCase(), email.trim().toLowerCase()) && same(body.password ?? '', password);
  if (!ok) {
    if (++fails >= 5) { lockUntil = Date.now() + 60_000; fails = 0; }
    await new Promise((r) => setTimeout(r, 600));
    return NextResponse.json({ error: 'Wrong email or password.' }, { status: 401 });
  }
  fails = 0;

  const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  let { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) {
    // First ever login: create the Supabase user with the same credentials.
    const up = await sb.auth.signUp({ email, password });
    if (up.error) return NextResponse.json({ error: up.error.message }, { status: 502 });
    if (!up.data.session) return NextResponse.json({ error: 'Supabase asked to confirm the email. Turn off "Confirm email" (Authentication > Providers > Email) or confirm it once, then try again.' }, { status: 502 });
    data = up.data as typeof data;
  }
  if (!data?.session) return NextResponse.json({ error: 'Could not start a session.' }, { status: 502 });
  return NextResponse.json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
}
