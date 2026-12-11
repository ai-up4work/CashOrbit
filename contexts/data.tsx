'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { getSupabase, isConfigured } from '@/lib/supabase';
import { computeModel, type Model } from '@/lib/model';
import { todayStr } from '@/lib/format';
import { SEED } from '@/data/seed';
import { loadViaGraphQL } from '@/lib/graphql';
import { useUI } from '@/contexts/ui';
import type { Account, Flow, Opening, Person, Tx, TxInput } from '@/types';

export interface Me {
  name: string;
  photo: string;
  hue: number | null;
}

interface DataCtx {
  configured: boolean;
  status: 'loading' | 'signedout' | 'ready';
  email: string;
  flows: Flow[];
  openFlow: Flow | null;
  viewFlow: Flow | null;
  readOnly: boolean;
  setViewFlow: (id: string | null) => void;
  people: Person[];
  accounts: Account[];
  model: Model;
  me: Me;
  personById: (id: string | null | undefined) => Person | undefined;
  ensurePerson: (name: string) => Promise<string | null>;
  saveTx: (input: TxInput, editId?: string) => Promise<string | null>;
  deleteTx: (id: string) => Promise<boolean>;
  savePerson: (id: string, patch: Partial<Pick<Person, 'name' | 'phone' | 'note' | 'hue' | 'photo'>>) => Promise<boolean>;
  saveMe: (me: Me) => Promise<boolean>;
  addAccount: (name: string, opening: number) => Promise<boolean>;
  saveAccount: (id: string, name: string, opening: number) => Promise<boolean>;
  deleteAccount: (id: string) => Promise<boolean>;
  finishFlow: (name: string, note: string, carry: boolean) => Promise<boolean>;
  importSeed: () => Promise<boolean>;
  signOut: () => Promise<void>;
  refresh: () => Promise<boolean>;
}

const Ctx = createContext<DataCtx>(null as unknown as DataCtx);
export const useData = () => useContext(Ctx);

const EMPTY_ME: Me = { name: '', photo: '', hue: null };

export function DataProvider({ children }: { children: ReactNode }) {
  const sb = getSupabase();
  const { toast } = useUI();
  const [user, setUser] = useState<User | null | undefined>(sb ? undefined : null);
  const [loaded, setLoaded] = useState(false);
  const [people, setPeople] = useState<Person[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [flows, setFlows] = useState<Flow[]>([]);
  const [openings, setOpenings] = useState<Opening[]>([]);
  const [txs, setTxs] = useState<Tx[]>([]);
  const [me, setMe] = useState<Me>(EMPTY_ME);
  const [viewId, setViewId] = useState<string | null>(null);

  // ---- session ----
  useEffect(() => {
    if (!sb) return;
    sb.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null));
    const { data: sub } = sb.auth.onAuthStateChange((_e, session) => setUser(session?.user ?? null));
    return () => sub.subscription.unsubscribe();
  }, [sb]);

  // ---- loading ----
  const load = useCallback(async (): Promise<boolean> => {
    if (!sb) return false;
    // Fast path: a single GraphQL request. Falls back to REST if GraphQL is off or the shape differs.
    const gql = await loadViaGraphQL();
    if (gql) {
      setPeople(gql.people);
      setAccounts(gql.accounts);
      setFlows(gql.flows);
      setOpenings(gql.openings);
      setTxs(gql.txs);
      setMe(gql.me ? { name: gql.me.name ?? '', photo: gql.me.photo ?? '', hue: gql.me.hue ?? null } : EMPTY_ME);
      return true;
    }
    const [p, a, f, o, t, m] = await Promise.all([
      sb.from('people').select('*').order('name'),
      sb.from('accounts').select('*').order('created_at'),
      sb.from('flows').select('*').order('created_at'),
      sb.from('flow_openings').select('*'),
      sb.from('transactions').select('*').order('created_at'),
      sb.from('my_profile').select('*').maybeSingle(),
    ]);
    const bad = [p, a, f, o, t, m].find((r) => r.error);
    if (bad?.error) {
      toast(bad.error.message.includes('relation') || bad.error.message.includes('schema cache') ? 'Database tables are missing. Run supabase/schema.sql first.' : bad.error.message);
      return false;
    }
    setPeople((p.data ?? []) as Person[]);
    setAccounts((a.data ?? []) as Account[]);
    setFlows((f.data ?? []) as Flow[]);
    setOpenings(((o.data ?? []) as Opening[]).map((x) => ({ ...x, amount: Number(x.amount) })));
    setTxs(((t.data ?? []) as Tx[]).map((x) => ({ ...x, amount: Number(x.amount) })));
    const mm = m.data as { name?: string; photo?: string; hue?: number | null } | null;
    setMe(mm ? { name: mm.name ?? '', photo: mm.photo ?? '', hue: mm.hue ?? null } : EMPTY_ME);
    return true;
  }, [sb, toast]);

  useEffect(() => {
    if (!sb || !user) {
      setLoaded(false);
      return;
    }
    let cancelled = false;
    (async () => {
      let ok = await load();
      if (!ok || cancelled) return;
      // First run: make the first open flow and the cash account. The unique indexes make this safe to repeat.
      const [fl, ac] = await Promise.all([sb.from('flows').select('id').limit(1), sb.from('accounts').select('id').eq('kind', 'cash').limit(1)]);
      if (!fl.data?.length) await sb.from('flows').insert({ name: 'My first flow' });
      if (!ac.data?.length) await sb.from('accounts').insert({ name: 'Cash in hand', kind: 'cash' });
      if (!fl.data?.length || !ac.data?.length) ok = await load();
      if (!cancelled) setLoaded(ok);
    })();
    return () => {
      cancelled = true;
    };
  }, [sb, user, load]);

  // Refresh when the app comes back to the foreground (e.g. after using it on another device).
  useEffect(() => {
    if (!loaded) return;
    const onVis = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [loaded, load]);

  const openFlow = useMemo(() => flows.find((f) => f.status === 'open') ?? null, [flows]);
  const viewFlow = useMemo(() => flows.find((f) => f.id === viewId) ?? openFlow, [flows, viewId, openFlow]);
  const readOnly = viewFlow?.status === 'closed';
  const model = useMemo(
    () => computeModel({ flow: viewFlow, people, accounts, openings, txs, today: todayStr() }),
    [viewFlow, people, accounts, openings, txs],
  );
  const personById = useCallback((id: string | null | undefined) => people.find((p) => p.id === id), [people]);

  const fail = (msg: string) => {
    toast(msg);
    return false;
  };
  const friendly = (e: { message: string; code?: string }) =>
    e.code === '23505' ? 'That name is already in use.' : e.code === '23503' ? 'Move or delete the entries that use this first.' : e.message;

  // ---- people ----
  const ensurePerson = useCallback(
    async (raw: string) => {
      const name = raw.trim();
      if (!sb || !name) return null;
      const hit = people.find((p) => p.name.toLowerCase() === name.toLowerCase());
      if (hit) return hit.id;
      const { data, error } = await sb.from('people').insert({ name }).select().single();
      if (error || !data) {
        toast(error ? friendly(error) : 'Could not add that person.');
        return null;
      }
      setPeople((prev) => [...prev, data as Person]);
      return (data as Person).id;
    },
    [sb, people, toast],
  );

  const savePerson: DataCtx['savePerson'] = async (id, patch) => {
    if (!sb) return false;
    const { error } = await sb.from('people').update(patch).eq('id', id);
    if (error) return fail(friendly(error));
    await load();
    return true;
  };

  const saveMe = async (m: Me) => {
    if (!sb || !user) return false;
    const { error } = await sb.from('my_profile').upsert({ user_id: user.id, name: m.name, photo: m.photo || null, hue: m.hue });
    if (error) return fail(friendly(error));
    setMe(m);
    return true;
  };

  // ---- transactions ----
  const saveTx: DataCtx['saveTx'] = async (input, editId) => {
    if (!sb || !openFlow) return null;
    const row = {
      kind: input.kind,
      tx_date: input.tx_date,
      amount: input.amount,
      person_id: input.person_id ?? null,
      income_name: input.income_name ?? null,
      cat: input.cat ?? null,
      due_date: input.due_date ?? null,
      account_id: input.account_id ?? null,
      account2_id: input.account2_id ?? null,
      ref_id: input.ref_id ?? null,
      note: input.note ?? null,
    };
    if (editId) {
      const { error } = await sb.from('transactions').update(row).eq('id', editId);
      if (error) {
        fail(friendly(error));
        return null;
      }
      await load();
      return editId;
    }
    const { data, error } = await sb.from('transactions').insert({ ...row, flow_id: openFlow.id }).select('id').single();
    if (error || !data) {
      fail(error ? friendly(error) : 'Could not save.');
      return null;
    }
    await load();
    return (data as { id: string }).id;
  };

  const deleteTx = async (id: string) => {
    if (!sb) return false;
    const { error } = await sb.from('transactions').delete().eq('id', id);
    if (error) return fail(friendly(error));
    await load();
    return true;
  };

  // ---- accounts ----
  const addAccount = async (name: string, opening: number) => {
    if (!sb) return false;
    const { data, error } = await sb.from('accounts').insert({ name, kind: 'bank' }).select().single();
    if (error || !data) return fail(error ? friendly(error) : 'Could not add the account.');
    if (opening && openFlow) {
      const r = await sb.from('flow_openings').insert({ flow_id: openFlow.id, account_id: (data as Account).id, amount: opening });
      if (r.error) return fail(friendly(r.error));
    }
    await load();
    return true;
  };

  const saveAccount = async (id: string, name: string, opening: number) => {
    if (!sb) return false;
    const a = accounts.find((z) => z.id === id);
    if (a && a.kind !== 'cash') {
      const r = await sb.from('accounts').update({ name }).eq('id', id);
      if (r.error) return fail(friendly(r.error));
    }
    if (openFlow) {
      const r = await sb.from('flow_openings').upsert({ flow_id: openFlow.id, account_id: id, amount: opening }, { onConflict: 'flow_id,account_id' });
      if (r.error) return fail(friendly(r.error));
    }
    await load();
    return true;
  };

  const deleteAccount = async (id: string) => {
    if (!sb) return false;
    const { error } = await sb.from('accounts').delete().eq('id', id);
    if (error) return fail(friendly(error));
    await load();
    return true;
  };

  // ---- flows ----
  const finishFlow = async (name: string, note: string, carry: boolean) => {
    if (!sb || !openFlow) return false;
    const m = computeModel({ flow: openFlow, people, accounts, openings, txs, today: todayStr() });
    const carried = carry
      ? m.tx
          .filter((x) => ((x.kind === 'out' && x.cat !== 'Spent') || x.kind === 'borrow') && x.left > 0)
          .map((x) => ({
            kind: x.kind,
            tx_date: x.tx_date,
            amount: x.left,
            person_id: x.person_id,
            income_name: x.income_name,
            cat: x.cat,
            due_date: x.due_date,
            note: 'Carried from ' + name + (x.note ? ' · ' + x.note : ''),
          }))
      : [];
    const { error } = await sb.rpc('finish_flow', {
      p_flow: openFlow.id,
      p_name: name,
      p_note: note,
      p_summary: { received: m.received, left: m.totalAcc },
      p_openings: m.accounts.map((a) => ({ account_id: a.id, amount: m.bal[a.id] })),
      p_carry: carried,
    });
    if (error) return fail(error.message.includes('finish_flow') ? 'Run the latest supabase/schema.sql first.' : friendly(error));
    setViewId(null);
    await load();
    return true;
  };

  // ---- one-off import of the two spreadsheets ----
  const importSeed = async () => {
    if (!sb || !openFlow) return false;
    const cash = accounts.find((a) => a.kind === 'cash');
    if (!cash) return fail('No cash account yet. Reload and try again.');
    const ids = new Map<string, string>();
    for (const n of new Set(SEED.map((s) => s.person).filter(Boolean) as string[])) {
      const id = await ensurePerson(n);
      if (!id) return false;
      ids.set(n, id);
    }
    const keyId = new Map(SEED.map((s) => [s.key, crypto.randomUUID()]));
    const base = Date.now();
    const rows = SEED.map((s, i) => ({
      id: keyId.get(s.key),
      flow_id: openFlow.id,
      kind: s.kind,
      tx_date: s.date,
      amount: s.amount,
      person_id: s.person ? ids.get(s.person) : null,
      income_name: s.income ?? null,
      cat: s.cat ?? null,
      due_date: s.due ?? null,
      account_id: s.kind === 'income' || s.kind === 'out' || s.kind === 'return' ? cash.id : null,
      ref_id: s.ref ? keyId.get(s.ref) : null,
      note: s.note ?? null,
      created_at: new Date(base + i * 1000).toISOString(),
    }));
    const { error } = await sb.from('transactions').insert(rows);
    if (error) return fail(friendly(error));
    await load();
    return true;
  };

  const signOut = async () => {
    await sb?.auth.signOut();
    setLoaded(false);
    setViewId(null);
  };

  const status: DataCtx['status'] = !sb || user === null ? 'signedout' : user === undefined || !loaded ? 'loading' : 'ready';

  const value: DataCtx = {
    configured: isConfigured(),
    status,
    email: user?.email ?? '',
    flows,
    openFlow,
    viewFlow,
    readOnly,
    setViewFlow: setViewId,
    people,
    accounts,
    model,
    me,
    personById,
    ensurePerson,
    saveTx,
    deleteTx,
    savePerson,
    saveMe,
    addAccount,
    saveAccount,
    deleteAccount,
    finishFlow,
    importSeed,
    signOut,
    refresh: load,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
