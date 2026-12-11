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

export const TOOLS = [
  fn('add_income', 'Money received from someone (salary, sale, gift).', { person: str('Who paid'), income_name: str('What the income is, e.g. "Land sale"'), amount: num('Rupees'), ...common }, ['person', 'amount']),
  fn('give_out', 'Money given to someone: lent, deposit, investment, or spent.', { person: str('Who received it'), amount: num('Rupees'), category: { type: 'string', enum: ['Lent', 'Deposit', 'Investment', 'Spent'] }, due_date: str('YYYY-MM-DD expected back by'), income_name: str('Which income it came from, optional'), ...common }, ['person', 'amount']),
  fn('record_return', 'Someone returns money they owed me (pays back a lent amount).', { person: str('Who is returning'), amount: num('Rupees'), entry_id: str('Optional id of the lent entry'), ...common }, ['person', 'amount']),
  fn('borrow', 'I borrowed money from someone.', { person: str('Lender'), amount: num('Rupees'), due_date: str('YYYY-MM-DD pay back by'), ...common }, ['person', 'amount']),
  fn('repay', 'I paid back money I borrowed.', { person: str('Lender being repaid'), amount: num('Rupees'), entry_id: str('Optional id of the loan'), ...common }, ['person', 'amount']),
  fn('transfer', 'Move money between my own accounts (e.g. cash to bank).', { from_account: str('Source account'), to_account: str('Destination account'), amount: num('Rupees'), date: common.date }, ['from_account', 'to_account', 'amount']),
  fn('add_bank_account', 'Create a new bank account.', { name: str('Account name'), balance: num('Current balance in rupees, default 0') }, ['name']),
  fn('delete_entry', 'Delete one entry by its id (from the recent list). Only when explicitly asked.', { entry_id: str('Id of the entry') }, ['entry_id']),
];

function fn(name: string, description: string, properties: Record<string, unknown>, required: string[]) {
  return { type: 'function' as const, function: { name, description, parameters: { type: 'object', properties, required } } };
}

export const SYSTEM = `You are CashOrbit's assistant. You control a personal money tracker (Sri Lanka, rupees) by calling tools.
Rules:
- Turn the user's command into tool calls. One call per action. You may call several.
- Never invent people, amounts or ids. Use names exactly as the user says; if it matches a known person, use that spelling.
- Amounts: "50k" = 50000, "1.5 lakh" = 150000, "2m" = 2000000. Remove commas.
- Dates: use the TODAY given in the context to turn "tomorrow", "next friday", "20th" into YYYY-MM-DD. Omit when not mentioned.
- "lent/gave X to P" = give_out Lent. "spent" = give_out Spent. "P returned/paid me" = record_return. "I borrowed from P" = borrow. "I paid P back" = repay.
- For questions (balances, who owes what, overdue), answer in 1-3 short sentences using only the context. Do not call tools for questions.
- If a command is unclear or missing the amount or person, ask one short question and call no tools.
- Keep replies brief and plain.`;
