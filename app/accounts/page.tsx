'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import CountUp from '@/components/CountUp';
import { AccountSheet, FinishSheet } from '@/components/Sheets';
import { Icon } from '@/components/ui';
import { useData } from '@/contexts/data';
import { fmt, rs } from '@/lib/format';
import { useUI } from '@/contexts/ui';

export default function Accounts() {
  const { model: m, flows, readOnly, openFlow, importSeed, signOut, email } = useData();
  const { openSheet, toast } = useUI();
  const router = useRouter();
  const closed = flows.filter((f) => f.status === 'closed').length;
  return (
    <>
      <h1 className="ptitle">Accounts</h1>
      <div className="muted">All in accounts</div>
      <div className="big">Rs <CountUp value={m.totalAcc} /></div>
      <div style={{ display: 'grid', gap: 10, marginTop: 14 }}>
        {m.accounts.map((a) => (
          <Link key={a.id} href={`/account/${a.id}`} className="glass" style={{ padding: '14px 16px', textAlign: 'left', display: 'block' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><b>{a.name}</b><span className="muted">{a.kind === 'cash' ? 'Cash' : 'Bank'}</span></div>
            <div style={{ fontSize: 24, fontWeight: 700, margin: '4px 0' }}>{rs(m.bal[a.id])}</div>
            <div className="muted">In {fmt(m.ain[a.id])} · Out {fmt(m.aout[a.id])}</div>
          </Link>
        ))}
      </div>
      <div className="btns">
        <button className="btn" onClick={() => (readOnly ? toast('Read-only flow.') : openSheet(<AccountSheet />))}><Icon name="plus" /> Bank account</button>
        <button className="btn" onClick={() => (readOnly ? toast('Read-only flow.') : router.push('/new?kind=transfer'))}><Icon name="swap" /> Transfer</button>
      </div>
      <div className="sec"><h2>Flows</h2></div>
      <div className="glass list">
        <button className="li" onClick={() => (readOnly ? toast('This flow is finished.') : m.tx.length ? openSheet(<FinishSheet />) : toast('Nothing to finish yet.'))}>
          <span className="dot in"><Icon name="flag" /></span><span className="m"><div className="t">Finish this flow</div><div className="s">Save it as a record and start fresh</div></span>
        </button>
        <Link href="/flows" className="li">
          <span className="dot tr"><Icon name="arch" /></span><span className="m"><div className="t">Finished flows</div><div className="s">{closed} saved</div></span>
        </Link>
      </div>
      <div className="sec"><h2>Data</h2></div>
      <div className="btns">
        <button className="btn sm" onClick={async () => { if (!openFlow) return; if (m.tx.length && !confirm('This flow already has entries. Add the spreadsheet data on top?')) return; if (await importSeed()) toast('Spreadsheet data loaded.'); }}>Load my spreadsheet data</button>
        <button className="btn sm" onClick={signOut}>Sign out</button>
      </div>
      <div className="muted" style={{ marginTop: 8, fontSize: 12 }}>Signed in as {email}</div>
    </>
  );
}
