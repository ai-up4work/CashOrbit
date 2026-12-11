import { createClient } from '@supabase/supabase-js';
import { fuzzyFind } from './fuzzy';
import { computeModel, desc, type Model } from './model';
import type { Account, Flow, Opening, Person, Tx } from '@/types';

export interface Snap { model: Model; people: Person[]; accounts: Account[] }

/** Reads the signed-in user's own data (Row Level Security applies because we use their token). */
export async function loadSnap(url: string, anon: string, token: string, today: string): Promise<Snap> {
  const sb = createClient(url, anon, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
  const [p, a, f, o, t] = await Promise.all([
    sb.from('people').select('*'),
    sb.from('accounts').select('*'),
    sb.from('flows').select('*').eq('status', 'open'),
    sb.from('flow_openings').select('*'),
    sb.from('transactions').select('*'),
  ]);
  const err = [p, a, f, o, t].find((r) => r.error)?.error;
  if (err) throw new Error(err.message);
  const people = (p.data ?? []) as Person[];
  const accounts = (a.data ?? []) as Account[];
  const flow = ((f.data ?? []) as Flow[])[0] ?? null;
  const openings = ((o.data ?? []) as Opening[]).map((x) => ({ ...x, amount: Number(x.amount) }));
  const txs = ((t.data ?? []) as Tx[]).map((x) => ({ ...x, amount: Number(x.amount) }));
  return { model: computeModel({ flow, people, accounts, openings, txs, today }), people, accounts };
}

const money = (n: number) => 'Rs ' + Math.round(n).toLocaleString('en-US');

export function overview(s: Snap) {
  const m = s.model;
  return {
    accounts: m.accounts.map((a) => ({ name: a.name, balance: m.bal[a.id] })),
    in_accounts: m.totalAcc, owed_to_me: m.recv, i_owe: m.pay, net: m.net, overdue_items: m.overN,
  };
}

function entryRow(x: Model['tx'][number], m: Model) {
  return { id: x.id, what: desc(x, m), amount: x.amount, date: x.tx_date, due: x.due_date, left: x.left || undefined, status: x.st || undefined, note: x.note || undefined };
}

export function findPeople(s: Snap, query: string) {
  const hits = fuzzyFind(query, s.people, (p) => p.name).slice(0, 5);
  return hits.map(({ item, score }) => {
    const pt = s.model.parties[item.id];
    return { name: item.name, match: Math.round(score * 100) / 100, they_owe_me: pt?.left ?? 0, i_owe_them: pt?.owe ?? 0, overdue: Boolean(pt && (pt.over || pt.overOwe)) };
  });
}

export function personSummary(s: Snap, query: string) {
  const hit = fuzzyFind(query, s.people, (p) => p.name)[0];
  if (!hit) return { found: false, message: `Nobody matching "${query}" in the database.`, known_people: s.people.map((p) => p.name) };
  const p = hit.item;
  const m = s.model;
  const open = m.tx.filter((x) => x.pid === p.id && ((x.kind === 'out' && x.cat !== 'Spent') || x.kind === 'borrow') && x.left > 0);
  const pt = m.parties[p.id];
  return {
    found: true, name: p.name, match: Math.round(hit.score * 100) / 100,
    they_owe_me: pt?.left ?? 0, i_owe_them: pt?.owe ?? 0,
    summary: pt ? `${pt.left ? `${p.name} owes me ${money(pt.left)}. ` : ''}${pt.owe ? `I owe ${p.name} ${money(pt.owe)}.` : ''}`.trim() || `Nothing open with ${p.name}.` : `No lending or borrowing with ${p.name}.`,
    open_entries: open.map((x) => ({ ...entryRow(x, m), direction: x.kind === 'out' ? 'they owe me' : 'I owe them' })),
    recent: m.tx.filter((x) => x.pid === p.id).slice(-6).map((x) => entryRow(x, m)),
  };
}

export function listOpen(s: Snap, filter: string) {
  const m = s.model;
  let rows = m.tx.filter((x) => ((x.kind === 'out' && x.cat !== 'Spent') || x.kind === 'borrow') && x.left > 0);
  if (filter === 'lent') rows = rows.filter((x) => x.kind === 'out');
  if (filter === 'borrowed') rows = rows.filter((x) => x.kind === 'borrow');
  if (filter === 'overdue') rows = rows.filter((x) => x.over);
  return rows.slice(0, 30).map((x) => ({ ...entryRow(x, m), person: m.name(x.pid), direction: x.kind === 'out' ? 'they owe me' : 'I owe them' }));
}

export function searchEntries(s: Snap, q: string, kind: string) {
  const m = s.model;
  const ids = q ? new Set(fuzzyFind(q, s.people, (p) => p.name).map((r) => r.item.id)) : null;
  return m.tx
    .filter((x) => (!kind || x.kind === kind) && (!ids || (x.pid && ids.has(x.pid))))
    .slice(-15)
    .map((x) => ({ ...entryRow(x, m), person: m.name(x.pid) || undefined }));
}

export function runReadTool(name: string, a: Record<string, unknown>, s: Snap): unknown {
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  switch (name) {
    case 'find_person': return findPeople(s, str(a.query));
    case 'person_summary': return personSummary(s, str(a.person));
    case 'list_open': return listOpen(s, str(a.filter));
    case 'overview': return overview(s);
    case 'search_entries': return searchEntries(s, str(a.person), str(a.kind));
  }
  return { error: 'Unknown lookup' };
}
