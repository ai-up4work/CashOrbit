/**
 * The entries from the two original spreadsheets (Income Tracker and Borrowed Money Tracker).
 * "Load my spreadsheet data" on the Accounts tab imports these into your own database.
 */
export interface SeedRow {
  key: string;
  kind: 'income' | 'out' | 'return' | 'borrow' | 'repay';
  date: string;
  person?: string;
  income?: string;
  cat?: 'Lent' | 'Deposit' | 'Investment' | 'Spent';
  amount: number;
  due?: string;
  ref?: string;
  note?: string;
}

export const SEED: SeedRow[] = [
  { key: 'income1', kind: 'income', date: '2026-12-01', person: 'Buyer of Potuvil Land', income: 'Potuvil Land sale', amount: 2000000, note: 'Total Sales' },
  { key: 'out1', kind: 'out', date: '2026-12-01', person: 'MC', income: 'Potuvil Land sale', cat: 'Spent', amount: 20000, note: 'Bough stufff for Hasana' },
  { key: 'out2', kind: 'out', date: '2026-12-03', person: 'MC', income: 'Potuvil Land sale', cat: 'Lent', amount: 900000, due: '2026-12-20', note: 'Ticket Booking and fetching to UK(Should be returned to me' },
  { key: 'out3', kind: 'out', date: '2026-12-06', person: 'Abdullah', income: 'Potuvil Land sale', cat: 'Lent', amount: 150000, due: '2026-12-20', note: 'Lending' },
  { key: 'out4', kind: 'out', date: '2026-12-10', person: 'Hasana', income: 'Potuvil Land sale', cat: 'Lent', amount: 65000, due: '2027-01-05', note: 'Lending from the UK Money' },
  { key: 'out5', kind: 'out', date: '2026-12-10', person: 'MC', income: 'Potuvil Land sale', cat: 'Lent', amount: 200000, due: '2027-12-15' },
  { key: 'return1', kind: 'return', date: '2026-12-04', ref: 'out2', amount: 400000, note: 'Given to rustha in the airport and she transferred to comBank' },
  { key: 'return2', kind: 'return', date: '2026-12-06', ref: 'out2', amount: 294000, note: 'Returned after the flight after giving hasana 65000 and spend a little' },
  { key: 'borrow1', kind: 'borrow', date: '2026-03-01', person: 'Akram', amount: 700000, due: '2027-03-01', note: 'House loan settlement' },
  { key: 'borrow2', kind: 'borrow', date: '2026-07-01', person: 'Sajith', amount: 100000, due: '2027-03-01', note: 'Riyas loan settlement' },
  { key: 'borrow3', kind: 'borrow', date: '2026-03-01', person: 'Sameena Umma', amount: 600000, due: '2027-03-01', note: 'Eedu' },
  { key: 'borrow4', kind: 'borrow', date: '2026-11-20', person: 'Suhail Nana', amount: 50000, due: '2026-12-10', note: 'Phone bill' },
  { key: 'borrow5', kind: 'borrow', date: '2026-06-01', person: 'Hasana', amount: 580000, due: '2027-03-01', note: 'Hasana and maini' },
];
