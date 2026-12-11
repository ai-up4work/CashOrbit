import type { Account, Flow, Opening, Person, Tx } from '@/types';

/** A transaction plus everything we work out from it. */
export interface DTx extends Tx {
  /** The person this entry is about (returns and repayments take it from the entry they belong to). */
  pid: string | null;
  /** Income name, inherited by returns from the entry they belong to. */
  inc: string | null;
  back: number; // returned so far (for 'out')
  paid: number; // paid back so far (for 'borrow')
  left: number; // still open
  gain: number; // returned more than was lent
  st: string; // status text, '' when not applicable
  over: boolean;
}

export interface Party {
  id: string;
  name: string;
  lent: number;
  back: number;
  left: number;
  over: number;
  borrowed: number;
  paid: number;
  owe: number;
  overOwe: number;
  hasOut: boolean;
  hasLoan: boolean;
}

export interface Model {
  flow: Flow | null;
  accounts: Account[];
  bal: Record<string, number>;
  ain: Record<string, number>;
  aout: Record<string, number>;
  opening: Record<string, number>;
  tx: DTx[];
  by: Record<string, DTx>;
  parties: Record<string, Party>;
  srcs: Record<string, number>;
  totalAcc: number;
  recv: number;
  pay: number;
  net: number;
  overTo: number;
  overBy: number;
  overN: number;
  received: number;
  name: (id: string | null | undefined) => string;
  aname: (id: string | null | undefined) => string;
  delta: (x: Tx, accountId: string) => number;
}

export interface ModelInput {
  flow: Flow | null;
  people: Person[];
  accounts: Account[];
  openings: Opening[];
  txs: Tx[];
  today: string;
}

export function computeModel(i: ModelInput): Model {
  const { flow, today } = i;
  const pmap = new Map(i.people.map((p) => [p.id, p]));
  const accounts = [...i.accounts].sort((a, b) => (a.kind === 'cash' ? -1 : b.kind === 'cash' ? 1 : a.name.localeCompare(b.name)));
  const amap = new Map(accounts.map((a) => [a.id, a]));
  const name = (id?: string | null) => (id ? pmap.get(id)?.name ?? '(deleted)' : '');
  const aname = (id?: string | null) => (id ? amap.get(id)?.name ?? 'Account' : 'No account');

  const opening: Record<string, number> = {};
  accounts.forEach((a) => (opening[a.id] = 0));
  if (flow) i.openings.filter((o) => o.flow_id === flow.id).forEach((o) => (opening[o.account_id] = Number(o.amount) || 0));

  const raw = flow ? i.txs.filter((t) => t.flow_id === flow.id) : [];
  const tx: DTx[] = raw.map((t) => ({
    ...t,
    amount: Number(t.amount),
    pid: t.person_id,
    inc: t.income_name,
    back: 0,
    paid: 0,
    left: 0,
    gain: 0,
    st: '',
    over: false,
  }));
  const by: Record<string, DTx> = {};
  tx.forEach((x) => (by[x.id] = x));
  tx.forEach((x) => {
    const p = x.ref_id ? by[x.ref_id] : undefined;
    if (x.kind === 'return' && p) p.back += x.amount;
    if (x.kind === 'repay' && p) p.paid += x.amount;
    if ((x.kind === 'return' || x.kind === 'repay') && p) {
      x.pid = p.person_id;
      x.inc = p.income_name;
    }
  });
  tx.forEach((x) => {
    if (x.kind === 'out') {
      if (x.cat === 'Spent') {
        x.st = 'Spent';
      } else {
        x.left = Math.max(0, x.amount - x.back);
        x.gain = Math.max(0, x.back - x.amount);
        x.st = x.left <= 0 ? 'Returned' : x.due_date && x.due_date < today ? 'Overdue' : x.back > 0 ? 'Part returned' : 'Pending';
      }
    }
    if (x.kind === 'borrow') {
      x.left = Math.max(0, x.amount - x.paid);
      x.st = x.left <= 0 ? 'Paid back' : x.due_date && x.due_date < today ? 'Overdue' : x.paid > 0 ? 'Part paid' : 'Pending';
    }
    x.over = x.st === 'Overdue';
  });
  tx.sort((a, b) => a.tx_date.localeCompare(b.tx_date) || a.created_at.localeCompare(b.created_at));

  const delta = (x: Tx, id: string): number => {
    const amt = Number(x.amount);
    if (x.kind === 'income' || x.kind === 'return' || x.kind === 'borrow') return x.account_id === id ? amt : 0;
    if (x.kind === 'out' || x.kind === 'repay') return x.account_id === id ? -amt : 0;
    if (x.kind === 'transfer') return x.account_id === id ? -amt : x.account2_id === id ? amt : 0;
    return 0;
  };
  const bal: Record<string, number> = {};
  const ain: Record<string, number> = {};
  const aout: Record<string, number> = {};
  accounts.forEach((a) => {
    bal[a.id] = opening[a.id];
    ain[a.id] = 0;
    aout[a.id] = 0;
  });
  tx.forEach((x) =>
    accounts.forEach((a) => {
      const d = delta(x, a.id);
      bal[a.id] += d;
      if (d > 0) ain[a.id] += d;
      if (d < 0) aout[a.id] -= d;
    }),
  );

  const parties: Record<string, Party> = {};
  const srcs: Record<string, number> = {};
  const pt = (id: string): Party =>
    (parties[id] ||= { id, name: name(id), lent: 0, back: 0, left: 0, over: 0, borrowed: 0, paid: 0, owe: 0, overOwe: 0, hasOut: false, hasLoan: false });
  tx.forEach((x) => {
    if (x.kind === 'income' && x.pid) srcs[x.pid] = (srcs[x.pid] || 0) + x.amount;
    if (x.kind === 'out' && x.pid) {
      const p = pt(x.pid);
      p.hasOut = true;
      if (x.cat !== 'Spent') {
        p.lent += x.amount;
        p.back += x.back;
        p.left += x.left;
        if (x.over) p.over += x.left;
      }
    }
    if (x.kind === 'return' && x.pid) pt(x.pid).hasOut = true;
    if (x.kind === 'borrow' && x.pid) {
      const p = pt(x.pid);
      p.hasLoan = true;
      p.borrowed += x.amount;
      p.paid += x.paid;
      p.owe += x.left;
      if (x.over) p.overOwe += x.left;
    }
    if (x.kind === 'repay' && x.pid) pt(x.pid).hasLoan = true;
  });

  const totalAcc = accounts.reduce((s, a) => s + bal[a.id], 0);
  const sum = (k: string, f: (x: DTx) => number) => tx.filter((x) => x.kind === k).reduce((s, x) => s + f(x), 0);
  const recv = sum('out', (x) => x.left);
  const pay = sum('borrow', (x) => x.left);
  return {
    flow,
    accounts,
    bal,
    ain,
    aout,
    opening,
    tx,
    by,
    parties,
    srcs,
    totalAcc,
    recv,
    pay,
    net: totalAcc + recv - pay,
    overTo: tx.filter((x) => x.kind === 'out' && x.over).reduce((s, x) => s + x.left, 0),
    overBy: tx.filter((x) => x.kind === 'borrow' && x.over).reduce((s, x) => s + x.left, 0),
    overN: tx.filter((x) => x.over).length,
    received: sum('income', (x) => x.amount),
    name,
    aname,
    delta,
  };
}

export const KIND_LABEL: Record<string, string> = {
  income: 'Income',
  out: 'Give out',
  return: 'Returned',
  borrow: 'Borrow',
  repay: 'Repay',
  transfer: 'Transfer',
};

export function desc(x: DTx, m: Model): string {
  const who = m.name(x.pid);
  switch (x.kind) {
    case 'income':
      return 'Received from ' + who;
    case 'out':
      return x.cat === 'Spent' ? 'Spent · ' + who : (x.cat === 'Deposit' ? 'Deposit with ' : x.cat === 'Investment' ? 'Invested with ' : 'Lent to ') + who;
    case 'return':
      return 'Returned by ' + who;
    case 'borrow':
      return 'Borrowed from ' + who;
    case 'repay':
      return 'Repaid to ' + who;
    case 'transfer':
      return m.aname(x.account_id) + ' → ' + m.aname(x.account2_id);
  }
}

/** Money-in kinds show as +, money-out as −. */
export const isPlus = (x: Tx) => x.kind === 'income' || x.kind === 'return' || x.kind === 'borrow';
