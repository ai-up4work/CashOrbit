'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { AccountSheet } from '@/components/Sheets';
import { Icon, PageHead } from '@/components/ui';
import { useData } from '@/contexts/data';
import { ds, fmt, rs } from '@/lib/format';
import { desc } from '@/lib/model';
import { useUI } from '@/contexts/ui';

const dotCls = (k: string) => (k === 'income' || k === 'return' ? 'in' : k === 'out' ? 'out' : k === 'transfer' ? 'tr' : 'bor');
const dotIc = (k: string) => (k === 'income' || k === 'return' || k === 'borrow' ? 'down' : k === 'transfer' ? 'swap' : 'up');

export default function AccountPage() {
  const { id } = useParams<{ id: string }>();
  const { model: m, deleteAccount, readOnly } = useData();
  const { openSheet } = useUI();
  const router = useRouter();
  const a = m.accounts.find((z) => z.id === id);
  if (!a) return (<><PageHead title="Account" /><div className="muted">Not found.</div></>);
  let run = m.opening[id] || 0;
  const rows = m.tx.filter((x) => m.delta(x, id) !== 0).map((x) => {
    const d = m.delta(x, id);
    run += d;
    return (
      <Link key={x.id} href={`/tx/${x.id}`} className="li">
        <span className={'dot ' + dotCls(x.kind)}><Icon name={dotIc(x.kind)} /></span>
        <span className="m"><div className="t">{desc(x, m)}</div><div className="s">{ds(x.tx_date)} · balance {fmt(run)}</div></span>
        <span className="a" style={{ color: d > 0 ? 'var(--in)' : '#fff' }}>{d > 0 ? '+ ' : '− '}{fmt(Math.abs(d))}</span>
      </Link>
    );
  });
  return (
    <>
      <PageHead title={a.name} />
      <div className="glass hero">
        <div className="muted">Balance</div><div className="big">{rs(m.bal[id])}</div>
        <div className="chips3" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <div className="chip3"><b>{fmt(m.ain[id])}</b><span>Money in</span></div>
          <div className="chip3"><b>{fmt(m.aout[id])}</b><span>Money out</span></div>
        </div>
      </div>
      <div className="sec"><h2>Statement</h2></div>
      <div className="glass list">
        {(m.opening[id] || 0) !== 0 && (
          <div className="li"><span className="dot tr"><Icon name="wallet" /></span><span className="m"><div className="t">Opening balance</div></span><span className="a">{fmt(m.opening[id])}</span></div>
        )}
        {rows}
        {!rows.length && <div className="muted" style={{ padding: '14px 0' }}>No entries yet.</div>}
      </div>
      {!readOnly && (
        <div className="btns">
          <button className="btn" onClick={() => openSheet(<AccountSheet account={a} />)}>Edit</button>
          {a.kind !== 'cash' && (
            <button className="btn dng" onClick={async () => { if (confirm(`Delete ${a.name}? Entries using it must be moved first.`) && (await deleteAccount(id))) router.replace('/accounts'); }}>Delete</button>
          )}
        </div>
      )}
    </>
  );
}
