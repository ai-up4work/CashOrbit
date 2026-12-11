'use client';

import { useState } from 'react';
import FlowGraph, { type Filter } from '@/components/FlowGraph';
import { useData } from '@/contexts/data';

const FILTERS: [Filter, string][] = [['all', 'All'], ['in', 'Money in'], ['out', 'Lent'], ['borrow', 'Borrowed']];

export default function FlowPage() {
  const { model: m, people } = useData();
  const [filter, setFilter] = useState<Filter>('all');
  return (
    <>
      <h1 className="ptitle">Flow</h1>
      <div className="muted">Every line is a transaction. Dots show which way the money moves. Tap anything.</div>
      <div className="filt">
        {FILTERS.map(([k, l]) => <button key={k} className={'fc ' + (filter === k ? 'on' : '')} onClick={() => setFilter(k)}>{l}</button>)}
      </div>
      <div className="glass fgw"><FlowGraph m={m} filter={filter} people={people} /></div>
      <div className="legend">
        <span><i style={{ background: 'var(--in)' }} />In</span><span><i style={{ background: 'var(--out)' }} />Lent</span><span><i style={{ background: 'var(--bor)' }} />Borrowed</span>
        <span><i style={{ background: 'var(--tr)' }} />Transfer</span><span><i style={{ background: 'var(--sp)' }} />Spent</span><span><i style={{ background: 'var(--over)' }} />Overdue</span>
      </div>
      <div className="muted" style={{ marginTop: 6 }}>Thicker line = bigger amount. Settled loans stop flowing.</div>
    </>
  );
}
