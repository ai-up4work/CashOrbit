'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import FlowGraph, { type Filter } from './FlowGraph';
import { AccountSheet } from './Sheets';
import { Icon, PersonAvatar, SegBar } from './ui';
import { useData } from '@/contexts/data';
import { useUI } from '@/contexts/ui';
import { fmt, rs } from '@/lib/format';

// Dashboard panels for the web layout: the Flow, People and Accounts screens merged into the home page.

const FILTERS: [Filter, string][] = [['all', 'All'], ['in', 'Money in'], ['out', 'Lent'], ['borrow', 'Borrowed']];

export function FlowPanel() {
  const { model: m, people } = useData();
  const [filter, setFilter] = useState<Filter>('all');
  return (
    <section className="glass panel d-flow">
      <div className="phd">
        <h2>Money flow</h2>
        <div className="filt">{FILTERS.map(([k, l]) => <button key={k} className={'fc ' + (filter === k ? 'on' : '')} onClick={() => setFilter(k)}>{l}</button>)}</div>
      </div>
      <div className="fgw"><FlowGraph m={m} filter={filter} people={people} /></div>
      <div className="legend">
        <span><i style={{ background: 'var(--in)' }} />In</span><span><i style={{ background: 'var(--out)' }} />Lent</span><span><i style={{ background: 'var(--bor)' }} />Borrowed</span>
        <span><i style={{ background: 'var(--tr)' }} />Transfer</span><span><i style={{ background: 'var(--sp)' }} />Spent</span><span><i style={{ background: 'var(--over)' }} />Overdue</span>
      </div>
    </section>
  );
}

export function AccountsPanel() {
  const { model: m, readOnly, flows, openFlow, importSeed, signOut, email } = useData();
  const { openSheet, toast } = useUI();
  const router = useRouter();
  const closed = flows.filter((f) => f.status === 'closed').length;
  return (
    <section className="glass panel d-acc">
      <div className="phd"><h2>Accounts</h2><b className="muted">Rs {fmt(m.totalAcc)}</b></div>
      <div className="acgrid">
        {m.accounts.map((a) => (
          <Link key={a.id} href={`/account/${a.id}`} className="acmini">
            <div className="muted">{a.kind === 'cash' ? 'Cash' : 'Bank'} · {a.name}</div>
            <b>{rs(m.bal[a.id])}</b>
          </Link>
        ))}
      </div>
      <div className="btns" style={{ marginTop: 12 }}>
        <button className="btn sm" onClick={() => (readOnly ? toast('Read-only flow.') : openSheet(<AccountSheet />))}><Icon name="plus" /> Bank account</button>
        <button className="btn sm" onClick={() => (readOnly ? toast('Read-only flow.') : router.push('/new?kind=transfer'))}><Icon name="swap" /> Transfer</button>
      </div>
      <div className="atools">
        <div className="muted" style={{ fontSize: 12, marginBottom: 8 }}>Flows &amp; data</div>
        <div className="btns" style={{ marginTop: 0, flexWrap: 'wrap' }}>
          <Link href="/flows" className="btn sm"><Icon name="arch" /> Finished flows ({closed})</Link>
          <button className="btn sm" onClick={async () => { if (!openFlow) return; if (m.tx.length && !confirm('This flow already has entries. Add the spreadsheet data on top?')) return; if (await importSeed()) toast('Spreadsheet data loaded.'); }}>Load my spreadsheet data</button>
          <button className="btn sm" onClick={signOut}>Sign out</button>
        </div>
        <div className="muted" style={{ marginTop: 8, fontSize: 12 }}>Signed in as {email}</div>
      </div>
    </section>
  );
}

export function PeoplePanel() {
  const { model: m, personById } = useData();
  const arr = Object.values(m.parties).sort((a, b) => b.left + b.owe - (a.left + a.owe));
  return (
    <section className="glass panel d-ppl">
      <div className="phd"><h2>People</h2><span className="muted">{arr.length}</span></div>
      <div className="plist">
        {arr.map((p) => {
          const net = p.left - p.owe;
          const sub = p.hasOut && p.hasLoan ? 'Both ways' : p.hasLoan ? 'Lender' : 'Borrower';
          const fr = p.hasLoan && !p.hasOut ? (p.borrowed ? p.paid / p.borrowed : 0) : p.lent ? p.back / p.lent : 0;
          return (
            <Link key={p.id} href={`/person/${p.id}`} className="li">
              <PersonAvatar person={personById(p.id)} size={40} />
              <span className="m"><div className="t">{p.name}</div><div className="s">{sub}{p.over || p.overOwe ? ' · overdue' : ''}</div><SegBar frac={fr} thin n={12} /></span>
              <span className="a" style={{ color: net >= 0 ? 'var(--in)' : 'var(--bor)' }}>{net === 0 ? 'Settled' : (net > 0 ? '+ ' : '− ') + fmt(Math.abs(net))}</span>
            </Link>
          );
        })}
        {!arr.length && <div className="muted" style={{ padding: '10px 0' }}>Nobody yet.</div>}
      </div>
    </section>
  );
}

export function ToolsPanel() {
  const { model: m, flows, readOnly, openFlow, importSeed, signOut, email } = useData();
  const { openSheet, toast } = useUI();
  const closed = flows.filter((f) => f.status === 'closed').length;
  return (
    <section className="glass panel d-tools">
      <div className="phd"><h2>Flows &amp; data</h2></div>
      <div className="btns" style={{ marginTop: 0, flexWrap: 'wrap' }}>
        <Link href="/flows" className="btn sm"><Icon name="arch" /> Finished flows ({closed})</Link>
        <button className="btn sm" onClick={async () => { if (!openFlow) return; if (m.tx.length && !confirm('This flow already has entries. Add the spreadsheet data on top?')) return; if (await importSeed()) toast('Spreadsheet data loaded.'); }}>Load my spreadsheet data</button>
        <button className="btn sm" onClick={signOut}>Sign out</button>
      </div>
      <div className="muted" style={{ marginTop: 8, fontSize: 12 }}>Signed in as {email}</div>
    </section>
  );
}
