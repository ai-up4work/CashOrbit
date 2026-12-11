'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useMemo, useState } from 'react';
import { Icon, PageHead, PersonAvatar } from '@/components/ui';
import { useData } from '@/contexts/data';
import { fmt, ds, rs, todayStr } from '@/lib/format';
import { KIND_LABEL } from '@/lib/model';
import { useUI } from '@/contexts/ui';
import type { Cat, Kind } from '@/types';

const KINDS: [Kind, string][] = [['income', 'in'], ['out', 'lend'], ['return', 'ret'], ['borrow', 'borrow'], ['repay', 'repay'], ['transfer', 'swap']];
const CATS: Cat[] = ['Lent', 'Deposit', 'Investment', 'Spent'];

function Radio({ on, label, sub, right, person, name, onClick }: { on: boolean; label: string; sub?: string; right?: string; person?: string | null; name?: string; onClick: () => void }) {
  const { personById } = useData();
  return (
    <button type="button" className="pickrow" onClick={onClick}>
      <span className={'rad ' + (on ? 'on' : '')}>{on && <Icon name="check" />}</span>
      {name && <PersonAvatar person={personById(person)} name={name} size={34} />}
      <span className="m"><div className="t" style={{ fontWeight: 600 }}>{label}</div>{sub && <div className="muted">{sub}</div>}</span>
      {right && <b style={{ color: 'var(--bor)' }}>{right}</b>}
    </button>
  );
}

function Form() {
  const sp = useSearchParams();
  const router = useRouter();
  const { model: m, people, accounts, saveTx, ensurePerson, readOnly } = useData();
  const { toast } = useUI();
  const editId = sp.get('edit');
  const edit = editId ? m.by[editId] : undefined;
  const cash = m.accounts[0]?.id ?? '';
  const initKind = (edit?.kind ?? (sp.get('kind') as Kind)) || 'income';
  const refQ = sp.get('ref') ?? edit?.ref_id ?? '';
  const prePerson = sp.get('person') ? m.name(sp.get('person')) : '';

  const [k, setK] = useState<Kind>(initKind);
  const [amt, setAmt] = useState(edit ? String(edit.amount) : '');
  const [note, setNote] = useState(edit?.note ?? '');
  const [party, setParty] = useState(edit ? m.name(edit.person_id) : prePerson);
  const [income, setIncome] = useState(edit?.income_name ?? '');
  const [cat, setCat] = useState<Cat>((edit?.cat as Cat) ?? 'Lent');
  const [due, setDue] = useState(edit?.due_date ?? '');
  const [date, setDate] = useState(edit?.tx_date ?? todayStr());
  const [acc, setAcc] = useState<string>(edit ? edit.account_id ?? '' : initKind === 'borrow' || initKind === 'repay' ? '' : cash);
  const [acc2, setAcc2] = useState<string>(edit?.account2_id ?? (m.accounts[1] ?? m.accounts[0])?.id ?? '');
  const [ref, setRef] = useState(refQ);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const names = useMemo(() => people.map((p) => p.name), [people]);
  const incs = useMemo(() => [...new Set(m.tx.map((x) => x.income_name).filter(Boolean))] as string[], [m.tx]);
  const pickKind = (kk: Kind) => {
    setK(kk);
    setAcc(kk === 'borrow' || kk === 'repay' ? '' : cash);
    setRef('');
  };

  if (readOnly) return (<><PageHead title="New entry" /><div className="muted">This flow is finished, so it is read-only.</div></>);

  const save = async () => {
    const amount = parseFloat(amt);
    if (!(amount > 0)) return setErr('Enter an amount above zero.');
    if (!date) return setErr('Pick a date.');
    const needsParty = ['income', 'out', 'borrow'].includes(k);
    if (needsParty && !party.trim()) return setErr('Enter the person or source.');
    if (k === 'income' && !income.trim()) return setErr('Enter an income name.');
    if ((k === 'return' || k === 'repay') && !ref) return setErr('Pick the entry this belongs to.');
    if (k === 'transfer' && acc === acc2) return setErr('Choose two different accounts.');
    setErr('');
    setBusy(true);
    let pid: string | null = null;
    if (needsParty) {
      pid = await ensurePerson(party);
      if (!pid) return setBusy(false);
    }
    const id = await saveTx(
      {
        kind: k,
        amount,
        tx_date: date,
        person_id: pid,
        income_name: k === 'income' || k === 'out' ? income.trim() || null : null,
        cat: k === 'out' ? cat : null,
        due_date: (k === 'out' && cat !== 'Spent') || k === 'borrow' ? due || null : null,
        account_id: k === 'borrow' || k === 'repay' ? acc || null : acc || cash,
        account2_id: k === 'transfer' ? acc2 : null,
        ref_id: k === 'return' || k === 'repay' ? ref : null,
        note: note.trim() || null,
      },
      edit?.id,
    );
    setBusy(false);
    if (id) {
      toast('Saved');
      router.replace(`/tx/${id}`);
    }
  };

  const refs = m.tx.filter((x) => (k === 'return' ? x.kind === 'out' && x.cat !== 'Spent' : x.kind === 'borrow')).filter((x) => x.left > 0 || x.id === ref);
  const accRows = (value: string, set: (v: string) => void, none: boolean) => (
    <div className="glass" style={{ overflow: 'hidden' }}>
      {(none ? [{ id: '', name: 'Not in an account' }] : []).concat(accounts.map((a) => ({ id: a.id, name: a.name }))).map((a) => (
        <Radio key={a.id || 'none'} on={value === a.id} label={a.name} sub={a.id ? rs(m.bal[a.id] ?? 0) : ''} onClick={() => set(a.id)} />
      ))}
    </div>
  );

  return (
    <>
      <PageHead title={edit ? 'Edit entry' : 'New entry'} />
      <div className="glass amtcard">
        <label htmlFor="f_amt">Enter amount</label>
        <div className="amtin"><sup>Rs</sup><input id="f_amt" type="number" inputMode="decimal" min="0" step="any" value={amt} onChange={(e) => setAmt(e.target.value)} placeholder="0" autoFocus /></div>
      </div>
      <div className="fl-label">What is it for?</div>
      <input className="tin" value={note} onChange={(e) => setNote(e.target.value)} placeholder={k === 'income' ? 'e.g. Land sale' : k === 'out' ? 'e.g. Ticket booking' : k === 'borrow' ? 'e.g. Phone bill' : 'Optional note'} />
      {!edit && (
        <>
          <div className="fl-label">Type</div>
          <div className="kinds">
            {KINDS.map(([kk, ic]) => (
              <button key={kk} type="button" className={'kind ' + (kk === k ? 'on' : '')} onClick={() => pickKind(kk)}><Icon name={ic} />{KIND_LABEL[kk]}</button>
            ))}
          </div>
        </>
      )}
      {['income', 'out', 'borrow'].includes(k) && (
        <>
          <div className="fl-label">{k === 'income' ? 'Received from' : k === 'out' ? 'Given to' : 'Borrowed from'}</div>
          <input className="tin" value={party} onChange={(e) => setParty(e.target.value)} placeholder="Name" list="people-list" />
          <datalist id="people-list">{names.map((n) => <option key={n} value={n} />)}</datalist>
          {names.length > 0 && (
            <div className="sw" style={{ marginTop: 8 }}>
              {names.slice(0, 8).map((n) => <button key={n} type="button" className={'fc ' + (party === n ? 'on' : '')} onClick={() => setParty(n)}>{n}</button>)}
            </div>
          )}
        </>
      )}
      {(k === 'income' || k === 'out') && (
        <>
          <div className="fl-label">{k === 'income' ? 'Income name' : 'From which income'}</div>
          <input className="tin" value={income || (k === 'out' ? incs[0] ?? '' : '')} onChange={(e) => setIncome(e.target.value)} placeholder="e.g. Land sale" />
        </>
      )}
      {k === 'out' && (
        <>
          <div className="fl-label">Type of giving</div>
          <div className="sw">{CATS.map((c) => <button key={c} type="button" className={'fc ' + (cat === c ? 'on' : '')} onClick={() => setCat(c)}>{c}</button>)}</div>
        </>
      )}
      {((k === 'out' && cat !== 'Spent') || k === 'borrow') && (
        <>
          <div className="fl-label">{k === 'out' ? 'Expected back by' : 'Pay back by'}</div>
          <input className="tin" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </>
      )}
      {(k === 'return' || k === 'repay') && (
        <>
          <div className="fl-label">{k === 'return' ? 'Which lent entry' : 'Which loan'}</div>
          <div className="glass" style={{ overflow: 'hidden' }}>
            {refs.map((x) => <Radio key={x.id} on={ref === x.id} label={m.name(x.pid)} sub={`of ${fmt(x.amount)} · ${ds(x.tx_date)}`} right={fmt(x.left)} person={x.pid} name={m.name(x.pid)} onClick={() => setRef(x.id)} />)}
            {!refs.length && <div className="muted" style={{ padding: 14 }}>Nothing open.</div>}
          </div>
        </>
      )}
      {k === 'transfer' ? (
        <>
          <div className="fl-label">From</div>{accRows(acc, setAcc, false)}
          <div className="fl-label">To</div>{accRows(acc2, setAcc2, false)}
        </>
      ) : (
        <>
          <div className="fl-label">{k === 'income' || k === 'return' ? 'Into account' : k === 'borrow' ? 'Received into' : k === 'repay' ? 'Paid from' : 'Paid from account'}</div>
          {accRows(acc, setAcc, k === 'borrow' || k === 'repay')}
        </>
      )}
      <div className="fl-label">Date</div>
      <input className="tin" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      <div className="err">{err}</div>
      <div style={{ height: 70 }} />
      <div className="bottom"><button className="btn w" onClick={save} disabled={busy}>{busy ? 'Saving…' : edit ? 'Save changes' : 'Save entry'}</button></div>
    </>
  );
}

export default function NewEntry() {
  return (
    <Suspense fallback={<div className="splash">Loading…</div>}>
      <Form />
    </Suspense>
  );
}
