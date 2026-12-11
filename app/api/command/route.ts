import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { SYSTEM, TOOLS } from '@/lib/commands';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Lightweight Groq bridge. No SDK: one fetch to Groq's OpenAI-compatible API.
 * Only signed-in users can call it (the Supabase token is checked), so the Groq key stays private.
 */
export async function POST(req: Request) {
  const groqKey = process.env.GROQ_API_KEY;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!groqKey) return NextResponse.json({ error: 'Add GROQ_API_KEY to your env file to use commands.' }, { status: 500 });
  if (!url || !anon) return NextResponse.json({ error: 'Supabase is not configured.' }, { status: 500 });

  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  const { data: u, error: ue } = await createClient(url, anon, { auth: { persistSession: false } }).auth.getUser(token);
  if (ue || !u.user) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });

  let body: { text?: string; context?: unknown } = {};
  try { body = await req.json(); } catch {}
  const text = (body.text ?? '').toString().slice(0, 600).trim();
  if (!text) return NextResponse.json({ error: 'Type a command first.' }, { status: 400 });
  const ctx = JSON.stringify(body.context ?? {}).slice(0, 7000);

  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${groqKey}` },
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
        temperature: 0.1,
        max_tokens: 700,
        tools: TOOLS,
        tool_choice: 'auto',
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: `CONTEXT (json): ${ctx}\n\nCOMMAND: ${text}` },
        ],
      }),
    });
    const j = await res.json();
    if (!res.ok) {
      const m = j?.error?.message || 'Groq request failed.';
      return NextResponse.json({ error: res.status === 429 ? 'Groq is rate limiting. Wait a moment and try again.' : m }, { status: 502 });
    }
    const msg = j.choices?.[0]?.message ?? {};
    const actions = (msg.tool_calls ?? []).map((c: { function: { name: string; arguments: string } }) => {
      let args: Record<string, unknown> = {};
      try { args = JSON.parse(c.function.arguments || '{}'); } catch {}
      return { tool: c.function.name, args };
    });
    return NextResponse.json({ reply: (msg.content ?? '').toString().trim(), actions });
  } catch {
    return NextResponse.json({ error: 'Could not reach Groq. Check your connection and key.' }, { status: 502 });
  }
}
