/**
 * Tool definitions for the Groq command assistant (OpenAI-style function calling).
 * The model only PROPOSES actions; the app shows them and runs them after you confirm.
 */
const str = (description: string) => ({ type: 'string', description });
const num = (description: string) => ({ type: 'number', description });
const common = {
  date: str('YYYY-MM-DD. Omit for today.'),
  account: str('Account name such as "Cash" or a bank name. Omit for cash.'),
  note: str('Short note, optional.'),
};

/** Lookups run on the server against the real database. They never change anything. */
export const READ_TOOLS = [
  fn('find_person', 'Fuzzy-search the people in the database by name (typos and partial names are fine).', { query: str('Name as the user said it') }, ['query']),
  fn('person_summary', 'Everything open with one person: what they owe me, what I owe them, open entries with ids and due dates. Use this before proposing anything about a person.', { person: str('Name as the user said it') }, ['person']),
  fn('list_open', 'List open loans.', { filter: { type: 'string', enum: ['all', 'lent', 'borrowed', 'overdue'] } }, []),
  fn('overview', 'Account balances and totals (in accounts, owed to me, I owe, net).', {}, []),
  fn('search_entries', 'Recent entries, optionally for one person and/or one kind.', { person: str('Optional name'), kind: { type: 'string', enum: ['income', 'out', 'return', 'borrow', 'repay', 'transfer'] } }, []),
];
export const READ_NAMES = new Set(READ_TOOLS.map((t) => t.function.name));

export const TOOLS = [
  fn('add_income', 'Money received from someone (salary, sale, gift).', { person: str('Who paid'), income_name: str('What the income is, e.g. "Land sale"'), amount: num('Rupees'), ...common }, ['person', 'amount']),
  fn('give_out', 'Money given to someone: lent, deposit, investment, or spent.', { person: str('Who received it'), amount: num('Rupees'), category: { type: 'string', enum: ['Lent', 'Deposit', 'Investment', 'Spent'] }, due_date: str('YYYY-MM-DD expected back by'), no_deadline: { type: 'boolean', description: 'true ONLY if the user explicitly said there is no deadline' }, income_name: str('Which income it came from, optional'), ...common }, ['person', 'amount']),
  fn('record_return', 'Someone returns money they owed me (pays back a lent amount).', { person: str('Who is returning'), amount: num('Rupees'), entry_id: str('Optional id of the lent entry'), ...common }, ['person', 'amount']),
  fn('borrow', 'I borrowed money from someone.', { person: str('Lender'), amount: num('Rupees'), due_date: str('YYYY-MM-DD pay back by'), no_deadline: { type: 'boolean', description: 'true ONLY if the user explicitly said there is no deadline' }, ...common }, ['person', 'amount']),
  fn('repay', 'I paid back money I borrowed.', { person: str('Lender being repaid'), amount: num('Rupees'), entry_id: str('Optional id of the loan'), ...common }, ['person', 'amount']),
  fn('transfer', 'Move money between my own accounts (e.g. cash to bank).', { from_account: str('Source account'), to_account: str('Destination account'), amount: num('Rupees'), date: common.date }, ['from_account', 'to_account', 'amount']),
  fn('add_bank_account', 'Create a new bank account.', { name: str('Account name'), balance: num('Current balance in rupees, default 0') }, ['name']),
  fn('delete_entry', 'Delete one entry by its id (from the recent list). Only when explicitly asked.', { entry_id: str('Id of the entry') }, ['entry_id']),
];

function fn(name: string, description: string, properties: Record<string, unknown>, required: string[]) {
  return { type: 'function' as const, function: { name, description, parameters: { type: 'object', properties, required } } };
}

export const SYSTEM = `You are CashOrbit's assistant. You control a personal money tracker (Sri Lanka, rupees) by calling tools.
You can LOOK UP the real database with find_person, person_summary, list_open, overview and search_entries. Use them freely; they change nothing.
- ALWAYS look a person up (person_summary) before proposing or answering anything about them. Never say you do not know someone without searching first. Names are fuzzy: "suhail", "sohail nana" and "Suhail Nana" are the same; use the exact name from the result.
- "settled / cleared / finished my account with P" means pay off everything open with P. Look up person_summary, then: if I owe them, propose repay for the full amount left on each open loan; if they owe me, propose record_return for the full amount; if both ways, ask which. If nothing is open, say so. Use the entry ids from the lookup.
- Answer questions (who owes what, balances, overdue) from lookups, not from memory.
IMPORTANT: Money is involved. NOTHING is saved when you call a tool. The app shows your proposal as cards and the user must tap Confirm. So only propose when you are sure.
Rules:
- Remember the whole conversation. Combine the user's earlier and later messages into the final actions.
- Before calling tools, make sure every detail is known. If anything is missing, ask ONE short question listing everything missing, and call NO tools:
  * amount and person for every action.
  * lent / deposit / investment: the date it should come back (due_date), or the user saying there is no deadline (no_deadline=true). Never guess a due date.
  * borrow: the date to pay back, or no deadline.
  * which account, when the context lists more than one account and the user did not say. Use "none" for a loan that did not go through an account.
- When the user answers your question, call the tools with ALL the details gathered so far (both the old and the new ones).
- If the user corrects something ("make it 60k", "not Ravi, Ravin"), propose the corrected full set of actions.
- Never invent people, amounts, dates or ids. If a name looks like a known person with a slightly different spelling, ask "Do you mean X?" before proposing.
- Amounts: "50k" = 50000, "1.5 lakh" = 150000, "2m" = 2000000. Remove commas.
- Dates: use TODAY from the context to turn "tomorrow", "next friday", "20th" into YYYY-MM-DD. Omit when not mentioned (the entry is dated today).
- "lent/gave X to P" = give_out Lent. "spent" = give_out Spent. "P returned/paid me" = record_return. "I borrowed from P" = borrow. "I paid P back" = repay.
- For questions, look up the data and answer in 1-3 short sentences. Do not propose actions for questions.
- Keep replies brief and plain. Do not say anything is done or saved.`;

type A = { tool: string; args: Record<string, unknown> };
const t = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const iso = (v: unknown) => /^\d{4}-\d\d-\d\d$/.test(t(v));

/**
 * Deterministic safety net: even if the model forgets to ask, an action with a missing
 * detail is turned into a question instead of a proposal.
 */
export function missingQuestions(actions: A[], accountNames: string[]): string[] {
  const q: string[] = [];
  let askedAccount = false;
  for (const a of actions) {
    const g = a.args;
    const who = t(g.person) || t(g.from_account) || 'this';
    const amt = Number(g.amount);
    if (['add_income', 'give_out', 'record_return', 'borrow', 'repay'].includes(a.tool) && !t(g.person)) q.push('Who is this with?');
    if (a.tool !== 'add_bank_account' && a.tool !== 'delete_entry' && !(amt > 0)) q.push(`How much is it for ${who}?`);
    if (a.tool === 'give_out' && (t(g.category) || 'Lent') !== 'Spent' && !iso(g.due_date) && g.no_deadline !== true)
      q.push(`When should ${t(g.person)} return the Rs ${amt.toLocaleString('en-US')}? Give a date, or say "no deadline".`);
    if (a.tool === 'borrow' && !iso(g.due_date) && g.no_deadline !== true)
      q.push(`By when will you pay back ${t(g.person)}? Give a date, or say "no deadline".`);
    const needsAcc = ['add_income', 'give_out', 'record_return', 'borrow', 'repay'].includes(a.tool);
    if (needsAcc && accountNames.length > 1 && !t(g.account) && !askedAccount) {
      askedAccount = true;
      const extra = a.tool === 'borrow' || a.tool === 'repay' ? ' or "none" if it did not go through an account' : '';
      q.push(`Which account should this use: ${accountNames.join(', ')}${extra}?`);
    }
    if (a.tool === 'transfer' && (!t(g.from_account) || !t(g.to_account))) q.push('Which accounts is the transfer from and to?');
  }
  return [...new Set(q)];
}
