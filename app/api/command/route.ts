import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { loadSnap, overview, runReadTool, type Snap } from '@/lib/assistant';
import { missingQuestions, READ_NAMES, READ_TOOLS, SYSTEM, TOOLS } from '@/lib/commands';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type ToolCall = { id: string; function: { name: string; arguments: string } };
type Msg = { role: string; content?: string | null; tool_calls?: ToolCall[]; tool_call_id?: string };

/**
 * Lightweight Groq bridge with database lookups. No SDK: plain fetch to Groq's OpenAI-compatible API.
 * The model may call read-only lookup tools (run here, on the signed-in user's own data) any number of
 * times, then it either answers or PROPOSES actions. Nothing is ever saved from this route.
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

  let body: { text?: string; today?: string; history?: { role?: string; content?: string }[] } = {};
  try { body = await req.json(); } catch {}
  const text = (body.text ?? '').toString().slice(0, 600).trim();
  if (!text) return NextResponse.json({ error: 'Type a command first.' }, { status: 400 });
  const today = /^\d{4}-\d\d-\d\d$/.test(body.today ?? '') ? (body.today as string) : new Date().toISOString().slice(0, 10);
  const history = (Array.isArray(body.history) ? body.history : [])
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-12)
    .map((m) => ({ role: m.role as string, content: (m.content as string).slice(0, 900) }));

  let snap: Snap;
  try { snap = await loadSnap(url, anon, token, today); } catch (e) {
    return NextResponse.json({ error: 'Could not read your data: ' + (e instanceof Error ? e.message : 'unknown error') }, { status: 502 });
  }
  const accountNames = snap.model.accounts.map((a) => a.name);

  const messages: Msg[] = [
    { role: 'system', content: SYSTEM },
    { role: 'system', content: `TODAY: ${today}. SNAPSHOT: ${JSON.stringify(overview(snap))}. Known people: ${snap.people.map((p) => p.name).join(', ') || 'none yet'}.` },
    ...history,
    { role: 'user', content: text },
  ];

  const groq = async () => {
    const res = await fetch((process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1') + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${groqKey}` },
      signal: AbortSignal.timeout(25000),
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
        temperature: 0.2, // low on purpose: this is money, so keep answers steady
        max_completion_tokens: 2048,
        reasoning_effort: 'medium',
        tools: [...READ_TOOLS, ...TOOLS],
        tool_choice: 'auto',
        messages,
      }),
    });
    const j = await res.json();
    if (!res.ok) throw new Error(res.status === 429 ? 'Groq is rate limiting. Wait a moment and try again.' : j?.error?.message || 'Groq request failed.');
    return (j.choices?.[0]?.message ?? {}) as { content?: string; tool_calls?: ToolCall[] };
  };

  try {
    const looked: string[] = [];
    for (let step = 0; step < 6; step++) {
      const msg = await groq();
      const calls = msg.tool_calls ?? [];
      const reads = calls.filter((c) => READ_NAMES.has(c.function.name));
      const writes = calls.filter((c) => !READ_NAMES.has(c.function.name));

      // Only proposals (no lookups pending): hand them to the app for confirmation.
      if (writes.length && !reads.length) {
        const actions = writes.map((c) => {
          let args: Record<string, unknown> = {};
          try { args = JSON.parse(c.function.arguments || '{}'); } catch {}
          return { tool: c.function.name, args };
        });
        const questions = missingQuestions(actions, accountNames);
        if (questions.length) return NextResponse.json({ reply: questions.join('\n'), actions: [], looked });
        return NextResponse.json({ reply: (msg.content ?? '').toString().trim(), actions, looked });
      }
      // No tools at all: it is a plain answer or a question to the user.
      if (!calls.length) return NextResponse.json({ reply: (msg.content ?? '').toString().trim(), actions: [], looked });

      // Run the lookups and let the model continue with the real data.
      messages.push({ role: 'assistant', content: msg.content ?? null, tool_calls: calls });
      for (const c of calls) {
        let out: unknown;
        if (READ_NAMES.has(c.function.name)) {
          let args: Record<string, unknown> = {};
          try { args = JSON.parse(c.function.arguments || '{}'); } catch {}
          out = runReadTool(c.function.name, args, snap);
          looked.push(c.function.name === 'overview' ? 'overview' : `${c.function.name}: ${String(Object.values(args)[0] ?? '')}`.trim());
        } else out = { skipped: 'Look things up first, then propose the action again with the real details.' };
        messages.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify(out).slice(0, 6000) });
      }
    }
    return NextResponse.json({ reply: 'I could not work that out. Please say it a bit more simply.', actions: [], looked });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Could not reach Groq. Check your connection and key.' }, { status: 502 });
  }
}
