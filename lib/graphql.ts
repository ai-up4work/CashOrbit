import { getSupabase } from '@/lib/supabase';
import type { Account, Flow, Opening, Person, Tx } from '@/types';

export interface Snapshot {
  people: Person[];
  accounts: Account[];
  flows: Flow[];
  openings: Opening[];
  txs: Tx[];
  me: { name: string | null; photo: string | null; hue: number | null } | null;
}

/**
 * One GraphQL round trip for everything the app needs, using Supabase's built-in
 * pg_graphql endpoint (/graphql/v1). Row Level Security still applies, so each
 * person only ever gets their own rows. Returns null on any problem so the caller
 * can fall back to the REST client.
 */
const QUERY = /* GraphQL */ `
  query CashOrbitSnapshot {
    peopleCollection(orderBy: [{ name: AscNullsLast }]) { edges { node { id name phone note hue photo } } }
    accountsCollection(orderBy: [{ created_at: AscNullsLast }]) { edges { node { id name kind } } }
    flowsCollection(orderBy: [{ created_at: AscNullsLast }]) { edges { node { id name note status closed_at summary created_at } } }
    flow_openingsCollection { edges { node { flow_id account_id amount } } }
    transactionsCollection(orderBy: [{ created_at: AscNullsLast }]) {
      edges { node { id flow_id kind tx_date amount person_id income_name cat due_date account_id account2_id ref_id note carry created_at } }
    }
    my_profileCollection { edges { node { name photo hue } } }
  }
`;

type Edges<T> = { edges: { node: T }[] };
const nodes = <T,>(c?: Edges<T>) => (c?.edges ?? []).map((e) => e.node);

export async function loadViaGraphQL(): Promise<Snapshot | null> {
  const sb = getSupabase();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!sb || !url || !key) return null;
  try {
    const { data } = await sb.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return null;
    const res = await fetch(`${url}/graphql/v1`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${token}` },
      body: JSON.stringify({ query: QUERY }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (json.errors?.length || !json.data) return null;
    const d = json.data;
    const num = (v: unknown) => Number(v);
    return {
      people: nodes<Person>(d.peopleCollection),
      accounts: nodes<Account>(d.accountsCollection),
      flows: nodes<Flow>(d.flowsCollection).map((f) => ({ ...f, summary: typeof f.summary === 'string' ? JSON.parse(f.summary) : f.summary })),
      openings: nodes<Opening>(d.flow_openingsCollection).map((o) => ({ ...o, amount: num(o.amount) })),
      txs: nodes<Tx>(d.transactionsCollection).map((t) => ({ ...t, amount: num(t.amount) })),
      me: nodes<Snapshot['me'] & object>(d.my_profileCollection)[0] ?? null,
    };
  } catch {
    return null;
  }
}
