export type Kind = 'income' | 'out' | 'return' | 'borrow' | 'repay' | 'transfer';
export type Cat = 'Lent' | 'Deposit' | 'Investment' | 'Spent';

export interface Person {
  id: string;
  name: string;
  phone: string | null;
  note: string | null;
  hue: number | null;
  photo: string | null;
}

export interface Account {
  id: string;
  name: string;
  kind: 'cash' | 'bank';
}

export interface FlowSummary {
  received: number;
  left: number;
}

export interface Flow {
  id: string;
  name: string;
  note: string | null;
  status: 'open' | 'closed';
  closed_at: string | null;
  summary: FlowSummary | null;
  created_at: string;
}

export interface Opening {
  flow_id: string;
  account_id: string;
  amount: number;
}

export interface Tx {
  id: string;
  flow_id: string;
  kind: Kind;
  tx_date: string;
  amount: number;
  person_id: string | null;
  income_name: string | null;
  cat: Cat | null;
  due_date: string | null;
  account_id: string | null;
  account2_id: string | null;
  ref_id: string | null;
  note: string | null;
  carry: boolean;
  created_at: string;
}

/** What the form sends when adding or editing an entry. */
export type TxInput = Partial<Omit<Tx, 'id' | 'flow_id' | 'created_at'>> & {
  kind: Kind;
  amount: number;
  tx_date: string;
};
