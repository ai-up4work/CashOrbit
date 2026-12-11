'use client';

import { useParams } from 'next/navigation';
import { PageHead, TxList } from '@/components/ui';
import { useData } from '@/contexts/data';
import { rs } from '@/lib/format';

export default function ListPage() {
  const { view } = useParams<{ view: string }>();
  const { model: m } = useData();
  let title = 'Overdue';
  let sub = `${rs(m.overTo)} to me · ${rs(m.overBy)} by me`;
  let items = m.tx.filter((x) => x.over);
  if (view === 'recv') [title, sub, items] = ['Owed to me', rs(m.recv) + ' still out', m.tx.filter((x) => x.kind === 'out' && x.left > 0)];
  else if (view === 'pay') [title, sub, items] = ['I owe', rs(m.pay) + ' to lenders', m.tx.filter((x) => x.kind === 'borrow' && x.left > 0)];
  else if (view === 'all') [title, sub, items] = ['All activity', m.tx.length + ' entries', m.tx.slice().reverse()];
  else if (view === 'spent') [title, sub, items] = ['Spent', '', m.tx.filter((x) => x.kind === 'out' && x.cat === 'Spent')];
  else if (view === 'ext') [title, sub, items] = ['Not in an account', 'Loans paid directly', m.tx.filter((x) => (x.kind === 'borrow' || x.kind === 'repay') && !x.account_id)];
  return (
    <>
      <PageHead title={title} />
      {sub && <div className="muted">{sub}</div>}
      <div style={{ marginTop: 12 }}><TxList items={items} m={m} /></div>
    </>
  );
}
