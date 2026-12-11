'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { PageHead, Pill, SegBar, TxList } from '@/components/ui';
import { useData } from '@/contexts/data';
import { dd, relDue, rs } from '@/lib/format';
import { desc, KIND_LABEL } from '@/lib/model';
import { useUI } from '@/contexts/ui';

export default function TxPage() {
  const { id } = useParams<{ id: string }>();
  const { model: m, deleteTx, readOnly } = useData();
  const { toast } = useUI();
  const router = useRouter();
  const x = m.by[id];
  if (!x) return (<><PageHead title="Entry" /><div className="muted">Not found.</div></>);
  const rel = m.tx.filter((y) => y.ref_id === x.id);
  const tot = x.kind === 'out' ? x.back : x.paid;
  const loan = (x.kind === 'out' && x.cat !== 'Spent') || x.kind === 'borrow';
  return (
    <>
      <PageHead title={KIND_LABEL[x.kind]} />
      <div className="glass hero">
        <div className="muted">{desc(x, m)}</div>
        <div className="big">{rs(x.amount)}</div>
        <Pill st={x.st} />
        {loan && (<><SegBar frac={tot / x.amount} /><div className="row-split"><span className="pos">{rs(tot)} {x.kind === 'out' ? 'returned' : 'paid'}</span><span>{rs(x.left)} left</span></div></>)}
      </div>
      <dl className="dl">
        <dt>Date</dt><dd>{dd(x.tx_date)}</dd>
        {x.pid && <><dt>{x.kind === 'income' ? 'From' : 'Person'}</dt><dd><Link className="lk" href={`/person/${x.pid}`}>{m.name(x.pid)}</Link></dd></>}
        {x.inc && <><dt>Income</dt><dd>{x.inc}</dd></>}
        {x.kind === 'transfer' ? (
          <><dt>From</dt><dd>{m.aname(x.account_id)}</dd><dt>To</dt><dd>{m.aname(x.account2_id)}</dd></>
        ) : (
          <><dt>{x.kind === 'out' || x.kind === 'repay' ? 'Paid from' : 'Into'}</dt><dd>{x.account_id ? <Link className="lk" href={`/account/${x.account_id}`}>{m.aname(x.account_id)}</Link> : 'Not in an account'}</dd></>
        )}
        {x.due_date && <><dt>Due</dt><dd>{dd(x.due_date)} <span className={x.over ? 'neg' : 'muted'}>{x.left > 0 ? relDue(x.due_date) : ''}</span></dd></>}
        {x.note && <><dt>Note</dt><dd>{x.note}</dd></>}
      </dl>
      {rel.length > 0 && (<><div className="sec"><h2>{x.kind === 'out' ? 'Returns' : 'Repayments'}</h2></div><TxList items={rel} m={m} /></>)}
      {!readOnly && (
        <div className="btns" style={{ flexWrap: 'wrap' }}>
          {x.kind === 'out' && x.cat !== 'Spent' && x.left > 0 && <button className="btn w" onClick={() => router.push(`/new?kind=return&ref=${x.id}`)}>Record a return</button>}
          {x.kind === 'borrow' && x.left > 0 && <button className="btn w" onClick={() => router.push(`/new?kind=repay&ref=${x.id}`)}>Record a repayment</button>}
          <button className="btn" onClick={() => router.push(`/new?edit=${x.id}`)}>Edit</button>
          <button className="btn dng" onClick={async () => { if (confirm('Delete this entry?') && (await deleteTx(x.id))) { toast('Deleted'); router.back(); } }}>Delete</button>
        </div>
      )}
    </>
  );
}
