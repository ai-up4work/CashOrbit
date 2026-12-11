'use client';

import { useEffect, useRef, useState } from 'react';
import { useData } from '@/contexts/data';
import { useUI } from '@/contexts/ui';
import { fmt, rs, todayStr, dd } from '@/lib/format';
import { desc } from '@/lib/model';
import { getSupabase } from '@/lib/supabase';
import type { Account, Cat, Person } from '@/types';
import { Icon } from './ui';

interface Action { tool: string; args: Record<string, unknown> }
interface Plan { label: string; error?: string; run: () => Promise<boolean> }

const EXAMPLES = ['Lent 50k to Ravi, due next Friday', 'Suhail Nana paid back 20000 to cash', 'What is overdue?', 'Transfer 100000 from cash to Commercial Bank'];

export default function CommandSheet() {
  const d = useData();
  const { closeSheet, toast } = useUI();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState('');
  const [plans, setPlans] = useState<Plan[]>([]);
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

  const context = () => ({
    today,
    flow: d.viewFlow?.name,
    accounts: m.accounts.map((a) => ({ name: a.name, balance: m.bal[a.id] })),
    people: d.people.map((p) => p.name),
    totals: { inAccounts: m.totalAcc, owedToMe: m.recv, iOwe: m.pay, net: m.net, overdueCount: m.overN },
    open: m.tx.filter((x) => ((x.kind === 'out' && x.cat !== 'Spent') || x.kind === 'borrow') && x.left > 0).map((x) => ({ id: x.id, type: x.kind === 'out' ? 'lent' : 'borrowed', person: m.name(x.pid), left: x.left, due: x.due_date, overdue: x.over })),
    recent: m.tx.slice(-8).map((x) => ({ id: x.id, kind: x.kind, person: m.name(x.pid), amount: x.amount, date: x.tx_date })),
  });

  // ---------- turning a proposed action into something we can show and run ----------
  const S = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const N = (v: unknown) => Number(v);
  const dateOf = (v: unknown) => (/^\d{4}-\d\d-\d\d$/.test(S(v)) ? S(v) : today);
  const findAccount = (name: string, fallback: Account | undefined | null): Account | undefined | null => {
    if (!name) return fallback;
    const q = name.toLowerCase();
    if (q === 'cash' || q === 'cash in hand') return cash;
    return d.accounts.find((a) => a.name.toLowerCase() === q) ?? d.accounts.find((a) => a.name.toLowerCase().includes(q) || q.includes(a.name.toLowerCase()));
  };
  const findPerson = (name: string): Person | undefined => {
    const q = name.toLowerCase();
    const exact = d.people.find((p) => p.name.toLowerCase() === q);
    if (exact) return exact;
    const like = d.people.filter((p) => p.name.toLowerCase().includes(q) || q.includes(p.name.toLowerCase()));
    return like.length === 1 ? like[0] : undefined;
  };
  const who = (name: string) => findPerson(name)?.name ?? name;
  const bad = (label: string, error: string): Plan => ({ label, error, run: async () => false });

  const plan = (a: Action): Plan => {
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
        const inc = S(g.income_name) || m.tx.find((x) => x.kind === 'income')?.income_name || null;
        return { label: `${cat === 'Spent' ? 'Spent' : cat} ${rs(amount)} ${cat === 'Spent' ? 'on' : 'to'} ${who(person)} from ${acc.name}${due ? `, due ${dd(due)}` : ''}`, run: async () => { const pid = await d.ensurePerson(person); return !!pid && !!(await d.saveTx({ kind: 'out', amount, tx_date: date, person_id: pid, cat, due_date: due, income_name: inc, account_id: acc.id, note })); } };
      }
      case 'record_return':
      case 'repay': {
        const isRet = a.tool === 'record_return';
        const acc = findAccount(S(g.account), cash);
        if (!acc) return bad(title, `No account called "${S(g.account)}".`);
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
          label: `${isRet ? `${who(person)} returns` : `Pay back ${who(person)}`} ${rs(amount)} ${isRet ? 'into' : 'from'} ${acc.name}${parts.length > 1 ? ` (split over ${parts.length} entries)` : ''}${over > 0 ? `. Note: Rs ${fmt(over)} more than the amount open` : ''}`,
          run: async () => { for (const q of parts) if (!(await d.saveTx({ kind: isRet ? 'return' : 'repay', amount: q.take, tx_date: date, ref_id: q.x.id, account_id: acc.id, note }))) return false; return true; },
        };
      }
      case 'borrow': {
        const acc = findAccount(S(g.account), null);
        if (acc === undefined) return bad(title, `No account called "${S(g.account)}".`);
        const due = /^\d{4}-\d\d-\d\d$/.test(S(g.due_date)) ? S(g.due_date) : null;
        return { label: `Borrow ${rs(amount)} from ${who(person)}${acc ? ` into ${acc.name}` : ' (not into an account)'}${due ? `, pay back by ${dd(due)}` : ''}`, run: async () => { const pid = await d.ensurePerson(person); return !!pid && !!(await d.saveTx({ kind: 'borrow', amount, tx_date: date, person_id: pid, due_date: due, account_id: acc?.id ?? null, note })); } };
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

  // ---------- talk to Groq ----------
  const send = async (cmd = text) => {
    const t = cmd.trim();
    if (!t || busy) return;
    if (d.readOnly) return setErr('This flow is finished, so it is read-only.');
    setBusy(true); setErr(''); setReply(''); setPlans([]);
    try {
      const sb = getSupabase();
      const token = (await sb?.auth.getSession())?.data.session?.access_token;
      const res = await fetch('/api/command', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token ?? ''}` }, body: JSON.stringify({ text: t, context: context() }) });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Something went wrong.');
      setReply(j.reply || '');
      setPlans((j.actions as Action[]).map(plan));
      if (!j.reply && !j.actions.length) setReply('I did not catch that. Try rephrasing.');
    } catch (e) { setErr(e instanceof Error ? e.message : 'Something went wrong.'); }
    setBusy(false);
  };

  const confirm = async () => {
    setBusy(true);
    let ok = 0;
    for (const p of plans) { if (p.error) continue; if (await p.run()) ok++; else break; }
    setBusy(false);
    if (ok) { toast(ok === 1 ? 'Done' : `Done: ${ok} actions`); setPlans([]); setText(''); setReply(''); closeSheet(); } else setErr('Could not save. Nothing was changed.');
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

  const runnable = plans.filter((p) => !p.error).length;
  return (
    <>
      <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Icon name="spark" /> Ask CashOrbit</h2>
      <div className="muted" style={{ margin: '4px 0 10px' }}>Type or say a command. You confirm before anything changes.</div>
      <div className="cmdrow">
        <input className="tin" value={text} autoFocus onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} placeholder="e.g. Lent 50k to Ravi" />
        {canTalk && <button className={'ib ' + (listening ? 'live' : '')} onClick={talk} aria-label="Speak"><Icon name="mic" /></button>}
        <button className="btn w sm" onClick={() => send()} disabled={busy || !text.trim()}>{busy ? '…' : 'Go'}</button>
      </div>
      {!plans.length && !reply && !busy && (
        <div className="sw" style={{ marginTop: 10 }}>{EXAMPLES.map((x) => <button key={x} className="fc" onClick={() => { setText(x); void send(x); }}>{x}</button>)}</div>
      )}
      {reply && <div className="glass" style={{ padding: 12, marginTop: 12, fontSize: 14 }}>{reply}</div>}
      {plans.map((p, i) => (
        <div key={i} className={'actc ' + (p.error ? 'bad' : '')}><b>{p.error ? 'Cannot do this' : 'Will do'}</b><div>{p.error ?? p.label}</div>{p.error && <div className="muted" style={{ fontSize: 12 }}>{p.label}</div>}</div>
      ))}
      <div className="err" role="alert">{err}</div>
      <div className="btns">
        <button className="btn" onClick={closeSheet}>Close</button>
        {runnable > 0 && <button className="btn w" onClick={confirm} disabled={busy}>{busy ? 'Saving…' : runnable > 1 ? `Confirm ${runnable}` : 'Confirm'}</button>}
      </div>
    </>
  );
}

interface SR { lang: string; interimResults: boolean; start: () => void; stop: () => void; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: () => void }
