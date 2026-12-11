// Run with: npm test
// Checks the money maths against the figures from the original spreadsheets.
import { computeModel } from '../lib/model';
import { SEED } from '../data/seed';
import type { Account, Flow, Person, Tx } from '../types';

const today = '2026-12-11';
const flow: Flow = { id: 'f1', name: 'Test', note: null, status: 'open', closed_at: null, summary: null, created_at: '2026-12-01' };
const cash: Account = { id: 'cash', name: 'Cash in hand', kind: 'cash' };
const people: Person[] = [];
const pid = (n: string) => {
  let p = people.find((x) => x.name === n);
  if (!p) people.push((p = { id: 'p' + people.length, name: n, phone: null, note: null, hue: null, photo: null }));
  return p.id;
};
const txs: Tx[] = SEED.map((r, i) => ({
  id: r.key,
  flow_id: 'f1',
  kind: r.kind,
  tx_date: r.date,
  amount: r.amount,
  person_id: r.person ? pid(r.person) : null,
  income_name: r.income ?? null,
  cat: r.cat ?? null,
  due_date: r.due ?? null,
  account_id: r.kind === 'income' || r.kind === 'out' || r.kind === 'return' ? 'cash' : null,
  account2_id: null,
  ref_id: r.ref ?? null,
  note: r.note ?? null,
  carry: false,
  created_at: `2026-12-01T00:00:${String(i).padStart(2, '0')}Z`,
}));

let bad = 0;
const eq = (label: string, got: number, want: number) => {
  const ok = got === want;
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}: ${got}${ok ? '' : ` (expected ${want})`}`);
};

const m = computeModel({ flow, people, accounts: [cash], openings: [], txs, today });
eq('cash in hand', m.bal.cash, 1359000);
eq('owed to me', m.recv, 621000);
eq('I owe', m.pay, 2030000);
eq('net position', m.net, -50000);
eq('overdue (by me)', m.overBy, 50000);
eq('overdue items', m.overN, 1);

// Record the repayment of Suhail Nana's loan from cash.
txs.push({ ...txs[0], id: 'rp1', kind: 'repay', amount: 50000, person_id: null, income_name: null, cat: null, due_date: null, ref_id: 'borrow4', account_id: 'cash', created_at: '2026-12-11T00:00:00Z' });
const m2 = computeModel({ flow, people, accounts: [cash], openings: [], txs, today });
eq('cash after repayment', m2.bal.cash, 1309000);
eq('I owe after repayment', m2.pay, 1980000);
eq('overdue after repayment', m2.overN, 0);

if (bad) {
  console.log(`\n${bad} check(s) failed`);
  process.exit(1);
}
console.log('\nAll checks passed');
