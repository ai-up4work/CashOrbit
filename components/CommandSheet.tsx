'use client';

import { useEffect, useRef, useState } from 'react';
import { useData } from '@/contexts/data';
import { useUI } from '@/contexts/ui';
import { fmt, rs, todayStr, dd } from '@/lib/format';
import { fuzzyFind } from '@/lib/fuzzy';
import { desc } from '@/lib/model';
import { getSupabase } from '@/lib/supabase';
import type { Account, Cat, Person } from '@/types';
import AiOrb, { type OrbState } from './AiOrb';
import { Icon } from './ui';

interface Action { tool: string; args: Record<string, unknown> }
interface Plan { label: string; error?: string; warns?: string[]; run: () => Promise<boolean> }
interface Msg { role: 'user' | 'assistant'; content: string }

// The conversation survives closing the sheet by accident. It is cleared after Confirm or "New".
let THREAD: Msg[] = [];

const EXAMPLES = ['Lent 50k to Ravi, due next Friday', 'Suhail Nana paid back 20000 to cash', 'What is overdue?', 'Transfer 100000 from cash to Commercial Bank'];

export default function CommandSheet() {
  const d = useData();
  const { assistant, closeAssistant, toast } = useUI();
  const [full, setFull] = useState(false);
  const [typing, setTyping] = useState(false);
  const [phase, setPhase] = useState(0);
  const drawer = useRef<HTMLDivElement>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msgs, setMsgsState] = useState<Msg[]>(THREAD);
  const setMsgs = (m: Msg[]) => { THREAD = m; setMsgsState(m); };
  const [plans, setPlans] = useState<Plan[]>([]);
  const [shown, setShown] = useState('');
  const [looked, setLooked] = useState<string[]>([]);
  const endRef = useRef<HTMLDivElement>(null);
  const convRef = useRef<HTMLDivElement>(null);
  // Scroll only the conversation itself. scrollIntoView would also scroll the app behind the drawer.
  useEffect(() => { const c = convRef.current; if (c) c.scrollTop = c.scrollHeight; }, [msgs, plans, busy, shown]);
  const [err, setErr] = useState('');
  const [listening, setListening] = useState(false);
  const rec = useRef<{ stop: () => void } | null>(null);
  const [canTalk, setCanTalk] = useState(false);
  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
    setCanTalk(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
  }, []);

  const m = d.model;
  const today = todayStr();
  const cash = d.accounts.find((a) => a.kind === 'cash');

  // ---------- turning a proposed action into something we can show and run ----------
  const S = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const N = (v: unknown) => Number(v);
  const dateOf = (v: unknown) => (/^\d{4}-\d\d-\d\d$/.test(S(v)) ? S(v) : today);
  const findAccount = (name: string, fallback: Account | undefined | null): Account | undefined | null => {
    if (!name) return fallback;
    const q = name.toLowerCase();
    if (q === 'none' || q === 'no account') return null;
    if (q === 'cash' || q === 'cash in hand') return cash;
    return d.accounts.find((a) => a.name.toLowerCase() === q) ?? d.accounts.find((a) => a.name.toLowerCase().includes(q) || q.includes(a.name.toLowerCase()));
  };
  const findPerson = (name: string): Person | undefined => {
    const hits = fuzzyFind(name, d.people, (p) => p.name, 0.75);
    return hits.length && (hits.length === 1 || hits[0].score - hits[1].score > 0.08) ? hits[0].item : undefined;
  };
  const who = (name: string) => findPerson(name)?.name ?? name;
  const bad = (label: string, error: string): Plan => ({ label, error, run: async () => false });

  const warn = (p: Plan, ...w: (string | false | undefined)[]): Plan => ({ ...p, warns: [...(p.warns ?? []), ...(w.filter(Boolean) as string[])] });
  const isNew = (name: string) => !findPerson(name);
  const short = (acc: Account | null | undefined, amt: number) => (acc && m.bal[acc.id] < amt ? `${acc.name} only has ${rs(m.bal[acc.id])}, so it would go negative.` : false);

  const plan0 = (a: Action): Plan => {
    const g = a.args;
    const amount = N(g.amount);
    const person = S(g.person);
    const note = S(g.note) || null;
    const date = dateOf(g.date);
    const title = a.tool.replace(/_/g, ' ');
    const needsAmount = a.tool !== 'delete_entry' && a.tool !== 'add_bank_account';
    if (needsAmount && !(amount > 0)) return bad(title, 'I need an amount above zero.');
    if (['add_income', 'give_out', 'record_return', 'borrow', 'repay'].includes(a.tool) && !person) return bad(title, 'I need a person.');

    switch (a.tool) {
      case 'add_income': {
        const acc = findAccount(S(g.account), cash);
        if (!acc) return bad(title, `No account called "${S(g.account)}".`);
        const income = S(g.income_name) || 'Income';
        return { label: `Income ${rs(amount)} from ${who(person)} into ${acc.name} (${income}, ${dd(date)})`, run: async () => { const pid = await d.ensurePerson(person); return !!pid && !!(await d.saveTx({ kind: 'income', amount, tx_date: date, person_id: pid, income_name: income, account_id: acc.id, note })); } };
      }
      case 'give_out': {
        const acc = findAccount(S(g.account), cash);
        if (!acc) return bad(title, `No account called "${S(g.account)}".`);
        const cat = (['Lent', 'Deposit', 'Investment', 'Spent'].includes(S(g.category)) ? S(g.category) : 'Lent') as Cat;
        const due = cat !== 'Spent' && /^\d{4}-\d\d-\d\d$/.test(S(g.due_date)) ? S(g.due_date) : null;
        if (cat !== 'Spent' && !due && g.no_deadline !== true) return bad(title, 'I still need a due date, or "no deadline".');
        const inc = S(g.income_name) || m.tx.find((x) => x.kind === 'income')?.income_name || null;
        return { label: `${cat} ${rs(amount)} ${cat === 'Spent' ? 'on' : 'to'} ${who(person)} from ${acc.name}, ${dd(date)}${cat === 'Spent' ? '' : due ? `, due back ${dd(due)}` : ', no deadline'}`, run: async () => { const pid = await d.ensurePerson(person); return !!pid && !!(await d.saveTx({ kind: 'out', amount, tx_date: date, person_id: pid, cat, due_date: due, income_name: inc, account_id: acc.id, note })); } };
      }
      case 'record_return':
      case 'repay': {
        const isRet = a.tool === 'record_return';
        const acc = findAccount(S(g.account), cash);
        if (acc === undefined || (isRet && !acc)) return bad(title, `No account called "${S(g.account)}".`);
        const p = findPerson(person);
        let open = m.tx.filter((x) => (isRet ? x.kind === 'out' && x.cat !== 'Spent' : x.kind === 'borrow') && x.left > 0 && p && x.pid === p.id);
        const eid = S(g.entry_id);
        if (eid) open = open.filter((x) => x.id === eid);
        open.sort((x, y) => (x.due_date || x.tx_date).localeCompare(y.due_date || y.tx_date));
        if (!open.length) return bad(title, isRet ? `${person} has nothing lent out.` : `You have no open loan from ${person}.`);
        let rest = amount;
        const parts = open.map((x, i) => { const take = i === open.length - 1 ? rest : Math.min(x.left, rest); rest -= take; return { x, take }; }).filter((q) => q.take > 0);
        const over = amount - open.reduce((sum, x) => sum + x.left, 0);
        return {
          label: `${isRet ? `${who(person)} returns` : `Pay back ${who(person)}`} ${rs(amount)} ${isRet ? 'into' : 'from'} ${acc ? acc.name : 'no account'}, ${dd(date)}${parts.length > 1 ? ` (split over ${parts.length} entries)` : ''}${over > 0 ? `. Note: Rs ${fmt(over)} more than the amount open` : ''}`,
          run: async () => { for (const q of parts) if (!(await d.saveTx({ kind: isRet ? 'return' : 'repay', amount: q.take, tx_date: date, ref_id: q.x.id, account_id: acc?.id ?? null, note }))) return false; return true; },
        };
      }
      case 'borrow': {
        const acc = findAccount(S(g.account), null);
        if (acc === undefined) return bad(title, `No account called "${S(g.account)}".`);
        const due = /^\d{4}-\d\d-\d\d$/.test(S(g.due_date)) ? S(g.due_date) : null;
        if (!due && g.no_deadline !== true) return bad(title, 'I still need a pay-back date, or "no deadline".');
        return { label: `Borrow ${rs(amount)} from ${who(person)}${acc ? ` into ${acc.name}` : ' (not into an account)'}${due ? `, pay back by ${dd(due)}` : ', no deadline'}, ${dd(date)}`, run: async () => { const pid = await d.ensurePerson(person); return !!pid && !!(await d.saveTx({ kind: 'borrow', amount, tx_date: date, person_id: pid, due_date: due, account_id: acc?.id ?? null, note })); } };
      }
      case 'transfer': {
        const from = findAccount(S(g.from_account), undefined);
        const to = findAccount(S(g.to_account), undefined);
        if (!from || !to) return bad(title, `I could not find the account "${!from ? S(g.from_account) : S(g.to_account)}".`);
        if (from.id === to.id) return bad(title, 'Choose two different accounts.');
        return { label: `Transfer ${rs(amount)} from ${from.name} to ${to.name}`, run: async () => !!(await d.saveTx({ kind: 'transfer', amount, tx_date: date, account_id: from.id, account2_id: to.id, note })) };
      }
      case 'add_bank_account': {
        const name = S(g.name);
        if (!name) return bad(title, 'I need an account name.');
        const bal = N(g.balance) || 0;
        return { label: `New bank account "${name}" with ${rs(bal)}`, run: () => d.addAccount(name, bal) };
      }
      case 'delete_entry': {
        const x = m.by[S(g.entry_id)];
        if (!x) return bad(title, 'I could not find that entry.');
        return { label: `Delete: ${desc(x, m)} (${rs(x.amount)}, ${dd(x.tx_date)})`, run: () => d.deleteTx(x.id) };
      }
    }
    return bad(title, 'I do not know how to do that yet.');
  };

  // Adds the safety checks that matter for money, whatever the model proposed.
  const plan = (a: Action): Plan => {
    const p = plan0(a);
    if (p.error) return p;
    const g = a.args;
    const amount = N(g.amount);
    const person = S(g.person);
    const date = dateOf(g.date);
    const acc = findAccount(S(g.account), cash);
    const due = S(g.due_date);
    const out = a.tool === 'give_out' || a.tool === 'repay';
    return warn(
      p,
      ['add_income', 'give_out', 'borrow'].includes(a.tool) && person && isNew(person) && `"${person}" is not in your people yet. A new person will be created.`,
      out && short(acc, amount),
      a.tool === 'transfer' && short(findAccount(S(g.from_account), undefined), amount),
      date !== today && `Dated ${dd(date)}, not today.`,
      /^\d{4}-\d\d-\d\d$/.test(due) && due < date && 'The due date is before the entry date.',
      amount >= 1000000 && 'This is a large amount. Check the zeros.',
      a.tool === 'delete_entry' && 'Deleting cannot be undone.',
    );
  };

  // ---------- talk to Groq (it only proposes; nothing is saved here) ----------
  const send = async (cmd = text) => {
    const t = cmd.trim();
    if (!t || busy) return;
    if (d.readOnly) return setErr('This flow is finished, so it is read-only.');
    const history = msgs;
    setMsgs([...history, { role: 'user', content: t }]);
    setText(''); setBusy(true); setErr(''); setPlans([]);
    try {
      const sb = getSupabase();
      const token = (await sb?.auth.getSession())?.data.session?.access_token;
      const res = await fetch('/api/command', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token ?? ''}` }, body: JSON.stringify({ text: t, today, history }) });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Something went wrong.');
      const ps = (j.actions as Action[]).map(plan);
      setPlans(ps);
      const said = j.reply || (ps.length ? 'Please check this before confirming.' : 'I did not catch that. Try rephrasing.');
      // Remember what was proposed so follow-ups ("make it 60k") work, and say it is not saved yet.
      const recap = ps.length ? `${said}\nProposed, NOT saved yet:\n${ps.map((p) => '- ' + (p.error ? `(cannot: ${p.error}) ` : '') + p.label).join('\n')}` : said;
      setMsgs([...history, { role: 'user', content: t }, { role: 'assistant', content: recap, }]);
      setShown(said);
      setLooked(Array.isArray(j.looked) ? j.looked : []);
    } catch (e) { setErr(e instanceof Error ? e.message : 'Something went wrong.'); }
    setBusy(false);
  };

  const fresh = () => { setLooked([]); setMsgs([]); setPlans([]); setShown(''); setErr(''); setText(''); };

  // Only this function writes to the database, and only when you tap Confirm.
  const confirm = async () => {
    setBusy(true);
    let ok = 0;
    const todo = plans.filter((p) => !p.error);
    for (const p of todo) { if (await p.run()) ok++; else break; }
    setBusy(false);
    if (ok === todo.length && ok > 0) { toast(ok === 1 ? 'Saved' : `Saved ${ok} actions`); fresh(); closeAssistant(); }
    else if (ok > 0) setErr(`Saved ${ok} of ${todo.length}, then one failed. Check your entries before trying again.`);
    else setErr('Could not save. Nothing was changed.');
  };

  const talk = () => {
    if (listening) return rec.current?.stop();
    const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
    const R = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!R) return;
    const r = new R();
    r.lang = 'en-US'; r.interimResults = false;
    r.onresult = (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => { const v = e.results[0][0].transcript; setText(v); void send(v); };
    r.onend = () => setListening(false); r.onerror = () => setListening(false);
    rec.current = r; setListening(true); r.start();
  };

  // --- the look: orb state, thinking captions, drag to expand / close ---
  const orb: OrbState = listening ? 'listening' : busy ? 'thinking' : typing ? 'speaking' : 'idle';
  const PHASES = ['Reading your data…', 'Matching names…', 'Checking balances…', 'Working it out…'];
  useEffect(() => {
    if (!busy) return;
    setPhase(0);
    const id = setInterval(() => setPhase((p) => (p + 1) % PHASES.length), 1100);
    return () => clearInterval(id);
  }, [busy]);
  useEffect(() => { if (!assistant) { setFull(false); rec.current?.stop(); } }, [assistant]);

  const drag = useRef({ y: 0, on: false });
  const down = (e: React.PointerEvent) => { drag.current = { y: e.clientY, on: true }; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); drawer.current?.classList.add('drag'); };
  const move = (e: React.PointerEvent) => {
    if (!drag.current.on || !drawer.current) return;
    const dy = e.clientY - drag.current.y;
    if (dy > 0) drawer.current.style.transform = `translateY(${dy}px)`;
  };
  const up = (e: React.PointerEvent) => {
    if (!drag.current.on || !drawer.current) return;
    const dy = e.clientY - drag.current.y;
    drag.current.on = false;
    drawer.current.classList.remove('drag');
    drawer.current.style.transform = '';
    if (dy > 120) full ? setFull(false) : closeAssistant();
    else if (dy < -60) setFull(true);
    else if (Math.abs(dy) < 6) setFull(!full);
  };

  const runnable = plans.filter((p) => !p.error).length;
  const blocked = plans.some((p) => p.error);
  const warned = plans.some((p) => p.warns?.length);
  const last = msgs.length - 1;
  const chatting = msgs.length > 0 || busy;
  const status = listening ? 'Listening…' : busy ? PHASES[phase] : typing ? 'Replying…' : plans.length ? 'Waiting for your confirmation' : 'Ready';
  const name = d.me.name || '';

  return (
    <div className={'aid ' + (assistant ? 'open' : '')} aria-hidden={!assistant}>
      <div className="bk" onClick={closeAssistant} />
      <div ref={drawer} className={'dr ' + (full ? 'full ' : '') + (chatting ? 'chatting ' : '') + orb} role="dialog" aria-label="CashOrbit assistant">
        <div className="grip" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}><i /></div>
        <div className="drtop">
          <span className="ttl"><Icon name="spark" /> CashOrbit AI</span>
          <span className="sp" />
          {msgs.length > 0 && <button className="link" onClick={fresh}>New</button>}
          <button className="ib sm" onClick={() => setFull(!full)} aria-label={full ? 'Shrink' : 'Expand'}><Icon name={full ? 'down' : 'up'} /></button>
          <button className="ib sm" onClick={closeAssistant} aria-label="Close"><Icon name="plus" className="x" /></button>
        </div>

        <div className="orbwrap">
          <div className="halo" />
          <AiOrb state={orb} />
        </div>
        <div className={'stat ' + orb}>{status}</div>

        <div className="conv" ref={convRef}>
          {!chatting && (
            <div className="hello">
              <h3>{name ? `Hi ${name}.` : 'Hi.'} What should we do?</h3>
              <p className="muted">Nothing is saved until you tap Confirm. I will ask if a detail is missing.</p>
              <div className="sw">{EXAMPLES.map((x) => <button key={x} className="fc" onClick={() => void send(x)}>{x}</button>)}</div>
            </div>
          )}
          {msgs.map((m, i) => {
            const body = m.role === 'assistant' ? m.content.split('\nProposed')[0] : m.content;
            const newest = m.role === 'assistant' && i === last;
            return (
              <div key={i} className={'bub ' + m.role + (newest ? ' live' : '')}>
                {newest ? <TypeLine key={body} text={shown || body} onTyping={setTyping} /> : body}
              </div>
            );
          })}
          {!busy && looked.length > 0 && <div className="looked">Checked your data: {looked.join(' · ')}</div>}
          {plans.map((p, i) => (
            <div key={i} className={'actc ' + (p.error ? 'bad' : p.warns?.length ? 'warn' : '')} style={{ animationDelay: `${i * 90}ms` }}>
              <b>{p.error ? 'Cannot do this' : 'Will do after you confirm'}</b>
              <div>{p.error ?? p.label}</div>
              {p.error && <div className="muted" style={{ fontSize: 12 }}>{p.label}</div>}
              {p.warns?.map((w, k) => <div key={k} className="wline">Check: {w}</div>)}
            </div>
          ))}
          {blocked && <div className="muted" style={{ marginTop: 8 }}>Tell me what to fix, for example the account name or date. Nothing was saved.</div>}
          <div className="err" role="alert">{err}</div>
          <div ref={endRef} />
        </div>

        {runnable > 0 && !blocked && (
          <div className="acts">
            <button className="btn" onClick={() => { setPlans([]); setMsgs([...msgs, { role: 'user', content: '(I cancelled that proposal.)' }]); }}>Cancel</button>
            <button className="btn w" onClick={confirm} disabled={busy}>{busy ? 'Saving…' : warned ? 'Confirm anyway' : runnable > 1 ? `Confirm ${runnable}` : 'Confirm'}</button>
          </div>
        )}

        <div className="dock">
          <input className="tin" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} placeholder={listening ? 'Listening…' : msgs.length ? 'Reply or correct something…' : 'Type a command or tap the mic'} />
          {text.trim() ? (
            <button className="mic send" onClick={() => send()} disabled={busy} aria-label="Send"><Icon name="send" /></button>
          ) : (
            <button className={'mic ' + (listening ? 'on' : '')} onClick={talk} disabled={!canTalk} aria-label={canTalk ? 'Speak' : 'Voice is not supported in this browser'}><Icon name="mic" /></button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Types the reply out like a live answer, then tells the orb it has finished. */
function TypeLine({ text, onTyping }: { text: string; onTyping: (b: boolean) => void }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { setN(text.length); return; }
    setN(0);
    onTyping(true);
    let i = 0;
    const id = setInterval(() => {
      i += 2;
      setN(i);
      if (i >= text.length) { clearInterval(id); onTyping(false); }
    }, 16);
    return () => { clearInterval(id); onTyping(false); };
  }, [text, onTyping]);
  return <>{text.slice(0, n)}{n < text.length && <span className="caret" />}</>;
}

interface SR { lang: string; interimResults: boolean; start: () => void; stop: () => void; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: () => void }
