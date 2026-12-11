'use client';

import Link from 'next/link';
import { PersonAvatar, SegBar } from '@/components/ui';
import { useData } from '@/contexts/data';
import { fmt } from '@/lib/format';

export default function People() {
  const { model: m, personById } = useData();
  const arr = Object.values(m.parties).sort((a, b) => b.left + b.owe - (a.left + a.owe));
  return (
    <>
      <h1 className="ptitle">People</h1>
      <div className="muted">Everyone you have lent to or borrowed from.</div>
      <div className="glass list" style={{ marginTop: 14 }}>
        {arr.map((p) => {
          const net = p.left - p.owe;
          const sub = p.hasOut && p.hasLoan ? 'Both ways' : p.hasLoan ? 'Lender' : 'Borrower';
          const fr = p.hasLoan && !p.hasOut ? (p.borrowed ? p.paid / p.borrowed : 0) : p.lent ? p.back / p.lent : 0;
          return (
            <Link key={p.id} href={`/person/${p.id}`} className="li">
              <PersonAvatar person={personById(p.id)} size={44} />
              <span className="m"><div className="t">{p.name}</div><div className="s">{sub}{p.over || p.overOwe ? ' · overdue' : ''}</div><SegBar frac={fr} thin n={14} /></span>
              <span className="a" style={{ color: net >= 0 ? 'var(--in)' : 'var(--bor)' }}>{net === 0 ? 'Settled' : (net > 0 ? '+ ' : '− ') + fmt(Math.abs(net))}</span>
            </Link>
          );
        })}
        {!arr.length && <div className="muted" style={{ padding: '14px 0' }}>Nobody yet.</div>}
      </div>
    </>
  );
}
