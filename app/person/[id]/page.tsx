'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ProfileSheet } from '@/components/Sheets';
import { Icon, PageHead, PersonAvatar, SegBar, TxList } from '@/components/ui';
import { useData } from '@/contexts/data';
import { dd, rs } from '@/lib/format';
import { useUI } from '@/contexts/ui';

export default function PersonPage() {
  const { id } = useParams<{ id: string }>();
  const { model: m, personById, readOnly } = useData();
  const { openSheet, toast } = useUI();
  const router = useRouter();
  const person = personById(id);
  const p = m.parties[id];
  if (!person) return (<><PageHead title="Person" /><div className="muted">Nobody here.</div></>);
  const a = m.tx.filter((x) => x.pid === id && x.kind !== 'income');
  const incomes = m.tx.filter((x) => x.pid === id && x.kind === 'income');
  const digits = (person.phone || '').replace(/\D/g, '');
  const wa = digits.length >= 8 ? (digits[0] === '0' ? '94' + digits.slice(1) : digits) : '';
  const due = m.tx.filter((z) => z.kind === 'out' && z.pid === id && z.left > 0 && z.due_date).sort((x, y) => x.due_date!.localeCompare(y.due_date!))[0];
  const msg = `Hi ${person.name}, a gentle reminder about ${rs(p?.left ?? 0)}${due ? ' due ' + dd(due.due_date) : ''}. Thank you!`;
  const remind = async () => {
    try { await navigator.clipboard.writeText(msg); toast('Reminder copied. Paste it in a message.'); } catch { toast(msg); }
  };
  const goAdd = (kind: string) => (readOnly ? toast('This flow is finished, so it is read-only.') : router.push(`/new?kind=${kind}&person=${id}`));
  return (
    <>
      <PageHead title={person.name} />
      <div className="glass" style={{ padding: 14, display: 'flex', gap: 12, alignItems: 'center', marginBottom: 12 }}>
        <PersonAvatar person={person} size={54} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 600 }}>{person.note || 'No note yet'}</div>
          <div className="muted">{person.phone || 'No phone number'}</div>
        </div>
        <button className="btn sm" onClick={() => openSheet(<ProfileSheet target={person} />)}>Edit</button>
      </div>
      {wa && (
        <div className="btns" style={{ margin: '-2px 0 12px' }}>
          <a className="btn sm" style={{ flex: 1, textDecoration: 'none' }} href={`https://wa.me/${wa}${p && p.left > 0 ? '?text=' + encodeURIComponent(msg) : ''}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
          <button className="btn sm" style={{ flex: 1 }} onClick={() => navigator.clipboard?.writeText(person.phone || '').then(() => toast('Number copied'))}>Copy number</button>
        </div>
      )}
      {p?.hasOut && (
        <div className="glass hero">
          <div className="muted">Owes me</div><div className="big">{rs(p.left)}</div>
          <SegBar frac={p.lent ? p.back / p.lent : 0} />
          <div className="row-split"><span className="pos">{rs(p.back)} returned</span><span className={p.over ? 'neg' : ''}>{rs(p.left)} left</span></div>
        </div>
      )}
      {p?.hasLoan && (
        <div className="glass hero" style={{ marginTop: 12 }}>
          <div className="muted">I owe</div><div className="big">{rs(p.owe)}</div>
          <SegBar frac={p.borrowed ? p.paid / p.borrowed : 0} />
          <div className="row-split"><span className="pos">{rs(p.paid)} paid back</span><span className={p.overOwe ? 'neg' : ''}>{rs(p.owe)} left</span></div>
        </div>
      )}
      {p?.hasOut && p.hasLoan && (
        <div className="muted" style={{ marginTop: 10, textAlign: 'center' }}>Net: {p.left >= p.owe ? 'they owe me ' : 'I owe them '}<b style={{ color: '#fff' }}>{rs(Math.abs(p.left - p.owe))}</b></div>
      )}
      <div className="sec">
        <h2>Transactions</h2>
        {p?.hasOut && p.left > 0 && <button className="rlink" onClick={remind}><Icon name="send" /> Send reminder</button>}
      </div>
      <TxList items={[...incomes, ...a]} m={m} empty="No entries with this person yet." />
      <div className="btns">
        <button className="btn" onClick={() => goAdd('out')}>Give out</button>
        <button className="btn" onClick={() => goAdd('borrow')}>Borrow</button>
      </div>
      <Link href="/people" style={{ display: 'none' }}>People</Link>
    </>
  );
}
