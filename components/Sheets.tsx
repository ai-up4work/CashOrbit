'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useData } from '@/contexts/data';
import { fmt, HUES, hueOf, rs } from '@/lib/format';
import { useUI } from '@/contexts/ui';
import type { Account, Person } from '@/types';
import { AvatarView } from './ui';

function readPhoto(file: File): Promise<string> {
  return new Promise((res) => {
    const r = new FileReader();
    r.onload = () => {
      const im = new Image();
      im.onload = () => {
        const c = document.createElement('canvas');
        c.width = c.height = 128;
        const m = Math.min(im.width, im.height);
        c.getContext('2d')!.drawImage(im, (im.width - m) / 2, (im.height - m) / 2, m, m, 0, 0, 128, 128);
        res(c.toDataURL('image/jpeg', 0.82));
      };
      im.onerror = () => res('');
      im.src = r.result as string;
    };
    r.onerror = () => res('');
    r.readAsDataURL(file);
  });
}

/** target = a person, or null for "my profile". */
export function ProfileSheet({ target }: { target: Person | null }) {
  const { me, saveMe, savePerson } = useData();
  const { closeSheet, toast } = useUI();
  const [name, setName] = useState(target ? target.name : me.name);
  const [phone, setPhone] = useState(target?.phone ?? '');
  const [note, setNote] = useState(target?.note ?? '');
  const [photo, setPhoto] = useState((target ? target.photo : me.photo) ?? '');
  const [hue, setHue] = useState<number | null>((target ? target.hue : me.hue) ?? null);
  const [err, setErr] = useState('');
  const cur = hue ?? hueOf(name || '?');

  const save = async () => {
    const n = name.trim();
    if (target && !n) return setErr('Name cannot be empty.');
    const ok = target ? await savePerson(target.id, { name: n, phone: phone.trim() || null, note: note.trim() || null, hue, photo: photo || null }) : await saveMe({ name: n, photo, hue });
    if (ok) {
      closeSheet();
      toast('Profile saved');
    }
  };
  return (
    <>
      <h2>{target ? 'Edit profile' : 'My profile'}</h2>
      <div className="pfrow" style={{ marginTop: 14 }}>
        <span><AvatarView name={name.trim() || '?'} photo={photo} hue={cur} size={68} /></span>
        <div style={{ display: 'grid', gap: 8 }}>
          <span className="btn sm fileb">
            Choose photo
            <input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setPhoto(await readPhoto(f)); }} />
          </span>
          <button className="btn sm" onClick={() => setPhoto('')}>Remove photo</button>
        </div>
      </div>
      <div className="fl-label">Name</div>
      <input className="tin" value={name} onChange={(e) => setName(e.target.value)} placeholder={target ? 'Name' : 'Your name'} />
      {target && (
        <>
          <div className="fl-label">Phone number</div>
          <input className="tin" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="e.g. 077 123 4567" />
          <div className="fl-label">Note</div>
          <input className="tin" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Cousin, lives in the UK" />
        </>
      )}
      <div className="fl-label">Colour</div>
      <div className="sw2">
        {HUES.map((h) => (
          <button key={h} type="button" className={'swt ' + (h === cur ? 'on' : '')} aria-label={'Colour ' + h} style={{ background: `hsl(${h} 70% 55%)` }} onClick={() => setHue(h)} />
        ))}
      </div>
      <div className="err">{err}</div>
      <div className="btns">
        <button className="btn" onClick={closeSheet}>Cancel</button>
        <button className="btn w" onClick={save}>Save</button>
      </div>
    </>
  );
}

export function AccountSheet({ account }: { account?: Account }) {
  const { addAccount, saveAccount, model } = useData();
  const { closeSheet } = useUI();
  const [name, setName] = useState(account?.name ?? '');
  const [bal, setBal] = useState(String(account ? model.opening[account.id] ?? 0 : 0));
  const [err, setErr] = useState('');
  const save = async () => {
    if (!name.trim()) return setErr('Give the account a name.');
    const v = parseFloat(bal) || 0;
    const ok = account ? await saveAccount(account.id, name.trim(), v) : await addAccount(name.trim(), v);
    if (ok) closeSheet();
  };
  return (
    <>
      <h2>{account ? 'Edit bank account' : 'Add bank account'}</h2>
      <div className="fl-label">Account name</div>
      <input className="tin" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Commercial Bank savings" disabled={account?.kind === 'cash'} />
      <div className="fl-label">{account ? 'Opening balance of this flow (Rs)' : 'Balance today (Rs)'}</div>
      <input className="tin" type="number" step="any" inputMode="decimal" value={bal} onChange={(e) => setBal(e.target.value)} />
      <div className="err">{err}</div>
      <div className="btns">
        <button className="btn" onClick={closeSheet}>Cancel</button>
        <button className="btn w" onClick={save}>Save</button>
      </div>
    </>
  );
}

export function FinishSheet() {
  const { model: m, finishFlow } = useData();
  const { closeSheet, toast } = useUI();
  const router = useRouter();
  const incs = [...new Set(m.tx.filter((x) => x.kind === 'income').map((x) => x.inc))].filter(Boolean) as string[];
  const open = m.recv > 0 || m.pay > 0;
  const [name, setName] = useState(incs.join(' + '));
  const [note, setNote] = useState('');
  const [carry, setCarry] = useState(true);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    const ok = await finishFlow(name.trim() || 'Finished flow', note.trim(), open && carry);
    setBusy(false);
    if (ok) {
      closeSheet();
      router.push('/');
      toast('Finished. Next flow starts from your balances.');
    }
  };
  return (
    <>
      <h2>Finish this flow</h2>
      <div className="muted" style={{ margin: '6px 0 12px' }}>Saves the whole graph as a record, clears the board, and starts the next flow from these balances.</div>
      <div className="fl-label" style={{ marginTop: 0 }}>Name</div>
      <input className="tin" value={name} onChange={(e) => setName(e.target.value)} />
      <div className="fl-label">Note (optional)</div>
      <input className="tin" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. All used up on the house" />
      <div className="glass" style={{ marginTop: 12, padding: '6px 14px' }}>
        {m.accounts.map((a) => (
          <div className="li" key={a.id}>
            <span className="m">{a.name}</span>
            <b>{fmt(m.bal[a.id])}</b>
          </div>
        ))}
      </div>
      {open && (
        <>
          <div className="muted" style={{ margin: '12px 0 6px' }}>Still open: {rs(m.recv)} owed to me, {rs(m.pay)} I owe</div>
          <label style={{ display: 'block', marginBottom: 6, fontSize: 14 }}>
            <input type="radio" checked={carry} onChange={() => setCarry(true)} /> Carry these into the next flow
          </label>
          <label style={{ display: 'block', fontSize: 14 }}>
            <input type="radio" checked={!carry} onChange={() => setCarry(false)} /> Keep them in the record only
          </label>
        </>
      )}
      <div className="btns">
        <button className="btn" onClick={closeSheet}>Cancel</button>
        <button className="btn w" onClick={go} disabled={busy}>{busy ? 'Saving…' : 'Finish'}</button>
      </div>
    </>
  );
}
