-- CashOrbit: load your spreadsheet data (Income Tracker + Borrowed Money Tracker) into YOUR account.
-- 1) Sign in to the app once first (this creates your user, your open flow and your cash account).
-- 2) Put your login email (the APP_EMAIL value) on the line marked EDIT ME.
-- 3) Paste this whole file into Supabase > SQL Editor and press Run.
-- Safe to run again: it does nothing if your open flow already has entries.

do $$
declare
  v_email text := 'you@example.com';   -- EDIT ME: same as APP_EMAIL
  uid uuid; fid uuid; cash uuid;
begin
  select id into uid from auth.users where lower(email) = lower(v_email) limit 1;
  if uid is null then raise exception 'No user with email %. Sign in to the app once first, then run this again.', v_email; end if;

  insert into public.flows (user_id, name) select uid, 'My first flow' where not exists (select 1 from public.flows where user_id = uid and status = 'open');
  select id into fid from public.flows where user_id = uid and status = 'open';

  insert into public.accounts (user_id, name, kind) select uid, 'Cash in hand', 'cash' where not exists (select 1 from public.accounts where user_id = uid and kind = 'cash');
  select id into cash from public.accounts where user_id = uid and kind = 'cash';

  if exists (select 1 from public.transactions where flow_id = fid) then
    raise notice 'Your open flow already has entries, so nothing was added.';
    return;
  end if;

  create temp table seed_rows (ord int, key text, kind text, tx_date date, amount numeric, person text, income text, cat text, due date, ref_key text, note text) on commit drop;
  insert into seed_rows values
    (1, 'income1', 'income', '2026-12-01', 2000000, 'Buyer of Potuvil Land', 'Potuvil Land sale', null, null, null, 'Total Sales'),
    (2, 'out1', 'out', '2026-12-01', 20000, 'MC', 'Potuvil Land sale', 'Spent', null, null, 'Bough stufff for Hasana'),
    (3, 'out2', 'out', '2026-12-03', 900000, 'MC', 'Potuvil Land sale', 'Lent', '2026-12-20', null, 'Ticket Booking and fetching to UK(Should be returned to me'),
    (4, 'out3', 'out', '2026-12-06', 150000, 'Abdullah', 'Potuvil Land sale', 'Lent', '2026-12-20', null, 'Lending'),
    (5, 'out4', 'out', '2026-12-10', 65000, 'Hasana', 'Potuvil Land sale', 'Lent', '2027-01-05', null, 'Lending from the UK Money'),
    (6, 'out5', 'out', '2026-12-10', 200000, 'MC', 'Potuvil Land sale', 'Lent', '2027-12-15', null, null),
    (7, 'return1', 'return', '2026-12-04', 400000, null, null, null, null, 'out2', 'Given to rustha in the airport and she transferred to comBank'),
    (8, 'return2', 'return', '2026-12-06', 294000, null, null, null, null, 'out2', 'Returned after the flight after giving hasana 65000 and spend a little'),
    (9, 'borrow1', 'borrow', '2026-03-01', 700000, 'Akram', null, null, '2027-03-01', null, 'House loan settlement'),
    (10, 'borrow2', 'borrow', '2026-07-01', 100000, 'Sajith', null, null, '2027-03-01', null, 'Riyas loan settlement'),
    (11, 'borrow3', 'borrow', '2026-03-01', 600000, 'Sameena Umma', null, null, '2027-03-01', null, 'Eedu'),
    (12, 'borrow4', 'borrow', '2026-11-20', 50000, 'Suhail Nana', null, null, '2026-12-10', null, 'Phone bill'),
    (13, 'borrow5', 'borrow', '2026-06-01', 580000, 'Hasana', null, null, '2027-03-01', null, 'Hasana and maini');

  insert into public.people (user_id, name) select distinct uid, person from seed_rows where person is not null on conflict (user_id, name) do nothing;

  create temp table seed_ids on commit drop as select key, gen_random_uuid() as id from seed_rows;

  insert into public.transactions (id, user_id, flow_id, kind, tx_date, amount, person_id, income_name, cat, due_date, account_id, ref_id, note, created_at)
  select i.id, uid, fid, r.kind, r.tx_date, r.amount, p.id, r.income, r.cat, r.due,
         case when r.kind in ('income','out','return') then cash end,
         ri.id, r.note, now() + (r.ord * interval '1 second')
  from seed_rows r
  join seed_ids i on i.key = r.key
  left join public.people p on p.user_id = uid and p.name = r.person
  left join seed_ids ri on ri.key = r.ref_key
  order by r.ord;
end $$;

