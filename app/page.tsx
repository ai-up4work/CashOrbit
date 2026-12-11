'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import CountUp from '@/components/CountUp';
import { FinishSheet } from '@/components/Sheets';
import { Icon, PersonAvatar, SegBar, TxRow } from '@/components/ui';
import { useData } from '@/contexts/data';
import { dd, ds, fmt, relDue, rs } from '@/lib/format';
import { useUI } from '@/contexts/ui';
import { useDesktop } from '@/components/useDesktop';
import { AccountsPanel, FlowPanel, PeoplePanel } from '@/components/Panels';

export default function Home() {
  const { model: m, me, people, readOnly, viewFlow, setViewFlow, personById } = useData();
  const { openSheet, toast } = useUI();
  const router = useRouter();
  const desk = useDesktop();

  const open = m.tx.filter((x) => ((x.kind === 'out' && x.cat !== 'Spent') || x.kind === 'borrow') && x.left > 0).sort((a, b) => (a.due_date || '9').localeCompare(b.due_date || '9'));
  const have = m.totalAcc + m.recv;
  const cover = m.pay > 0 ? have / m.pay : 1;
  const rec = m.tx.slice().sort((a, b) => b.tx_date.localeCompare(a.tx_date) || b.created_at.localeCompare(a.created_at)).slice(0, 6);
  const tp = Object.values(m.parties).sort((a, b) => b.left + b.owe - (a.left + a.owe)).slice(0, 3);
  const finish = () => {
    if (readOnly) return toast('This flow is finished, so it is read-only.');
    if (!m.tx.length) return toast('Nothing to finish yet.');
    openSheet(<FinishSheet />);
  };

  return (
    <>
      {readOnly && (
        <div className="banner">
          <p><b>Finished flow: {viewFlow?.name}</b><br />Closed {dd(viewFlow?.closed_at?.slice(0, 10))}. Read-only.</p>
          <button className="btn w sm" onClick={() => setViewFlow(null)}>Back</button>
        </div>
      )}
      <div className="dash">
      <div className="greet">
        <h1 style={{ fontSize: 20 }}>Hello, {me.name || 'there'}</h1>
        <div className="muted" style={{ marginTop: 2 }}>Manage your money flow here</div>
      </div>
      <div className="glass hero d-hero" style={{ marginTop: 14 }}>
        {tp.length > 0 && (
          <div className="cluster">
            {tp[1] && <span className="c1"><PersonAvatar person={personById(tp[1].id)} size={50} /></span>}
            {tp[2] && <span className="c3"><PersonAvatar person={personById(tp[2].id)} size={50} /></span>}
            <span className="c2"><PersonAvatar person={personById(tp[0].id)} size={66} /></span>
          </div>
        )}
        <div className="muted">Net position</div>
        <div className={'big ' + (m.net < 0 ? 'neg' : '')}>{m.net < 0 ? '− ' : ''}Rs <CountUp value={Math.abs(m.net)} /></div>
        <SegBar frac={cover} />
        <div className="row-split"><span className="pos">{rs(have)} I have</span><span className="neg">{rs(m.pay)} I owe</span></div>
        <div className="chips3">
          <Link href="/accounts" className="chip3"><b>{fmt(m.totalAcc)}</b><span>In accounts</span></Link>
          <Link href="/list/recv" className="chip3"><b>{fmt(m.recv)}</b><span>Owed to me</span></Link>
          <Link href="/list/pay" className="chip3"><b>{fmt(m.pay)}</b><span>I owe</span></Link>
        </div>
        <div className="btns">
          <button className="btn w" onClick={() => (readOnly ? toast('This flow is finished, so it is read-only.') : router.push('/new'))}><Icon name="plus" /> Add entry</button>
          <button className="btn dk" onClick={finish}><Icon name="flag" /> Finish flow</button>
        </div>
      </div>

      {desk && <AccountsPanel />}
      {desk && <FlowPanel />}
      {desk && <PeoplePanel />}
      <div className="bsec d-bills">
      <div className="sec"><h2>Open bills</h2><span className="muted">{open.length} open</span></div>
      {open.length ? (
        <div className="hs">
          {open.map((x) => {
            const done = x.kind === 'out' ? x.back : x.paid;
            return (
              <Link key={x.id} href={`/tx/${x.id}`} className="glass bill">
                <div className="h">
                  <span className={'tile ' + (x.kind === 'out' ? 'out' : 'bor')}><Icon name={x.kind === 'out' ? 'up' : 'down'} /></span>
                  <div style={{ minWidth: 0 }}>
                    <div className="n">{m.name(x.pid)}</div>
                    <div className="muted">{ds(x.tx_date)}{x.due_date ? ' · ' + relDue(x.due_date) : ''}</div>
                  </div>
                </div>
                <div className="bm">
                  <span className="stk"><PersonAvatar person={personById(x.pid)} size={24} /></span>
                  <b>{fmt(x.left)}</b><span className="muted">/ {fmt(x.amount)}</span>
                </div>
                <div className="gbar"><i style={{ width: `${Math.max(4, Math.min(100, (done / x.amount) * 100))}%` }} /></div>
                {x.over && <div className="neg" style={{ fontSize: 12, marginTop: 6, fontWeight: 600 }}>Overdue</div>}
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="muted">Nothing open. Everything is settled.</div>
      )}

      </div>
      <div className="asec d-act">
      <div className="sec">
        <h2>Recent activity</h2>
        <Link href="/list/all" className="ib sm" aria-label="All activity"><Icon name="sliders" /></Link>
      </div>
      <div className="glass list">
        {rec.map((x) => <TxRow key={x.id} x={x} m={m} />)}
        {!rec.length && <div className="muted" style={{ padding: '14px 0' }}>No entries yet. Tap + to add one{people.length ? '' : ', or load your spreadsheet data from Accounts'}.</div>}
      </div>
      </div>
      </div>
    </>
  );
}
