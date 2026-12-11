-- Money flow: database schema for Supabase (Postgres)
-- Run this whole file once: Supabase dashboard → SQL Editor → New query → paste → Run.
-- Every table is protected by Row Level Security, so each signed-in user only ever sees their own rows.

create extension if not exists pgcrypto;

-- People: everyone you lend to, borrow from, or receive money from.
create table if not exists public.people (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name       text not null,
  phone      text,
  note       text,
  hue        int,
  photo      text,                       -- small data-URL thumbnail (128px)
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

-- Your own profile (name and photo shown on the home screen).
create table if not exists public.my_profile (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  name    text,
  photo   text,
  hue     int
);

-- Accounts: one cash account plus any bank accounts.
create table if not exists public.accounts (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name       text not null,
  kind       text not null default 'bank' check (kind in ('cash','bank')),
  created_at timestamptz not null default now()
);
create unique index if not exists one_cash_account on public.accounts(user_id) where kind = 'cash';

-- Flows: one open flow at a time. Finishing a flow closes it (read-only record) and opens a fresh one.
create table if not exists public.flows (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name       text not null,
  note       text,
  status     text not null default 'open' check (status in ('open','closed')),
  closed_at  timestamptz,
  summary    jsonb,
  created_at timestamptz not null default now()
);
create unique index if not exists one_open_flow on public.flows(user_id) where status = 'open';

-- Opening balance of each account at the start of each flow (carried forward when a flow is finished).
create table if not exists public.flow_openings (
  flow_id    uuid not null references public.flows(id) on delete cascade,
  account_id uuid not null references public.accounts(id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  amount     numeric(14,2) not null default 0,
  primary key (flow_id, account_id)
);

-- Transactions: every line on the flow graph.
--   income   money received            person = who paid you, account = where it landed
--   out      money given out           person = who got it, cat = Lent / Deposit / Investment / Spent
--   return   money coming back         ref_id = the 'out' entry it repays
--   borrow   money you borrowed        person = lender
--   repay    you paying a loan back    ref_id = the 'borrow' entry
--   transfer between your accounts     account_id → account2_id
create table if not exists public.transactions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  flow_id     uuid not null references public.flows(id) on delete cascade,
  kind        text not null check (kind in ('income','out','return','borrow','repay','transfer')),
  tx_date     date not null default current_date,
  amount      numeric(14,2) not null check (amount > 0),
  person_id   uuid references public.people(id) on delete restrict,
  income_name text,
  cat         text check (cat in ('Lent','Deposit','Investment','Spent')),
  due_date    date,
  account_id  uuid references public.accounts(id) on delete restrict,
  account2_id uuid references public.accounts(id) on delete restrict,
  ref_id      uuid references public.transactions(id) on delete cascade,
  note        text,
  carry       boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists tx_flow_idx on public.transactions(flow_id);
create index if not exists tx_ref_idx  on public.transactions(ref_id);

-- Row Level Security: a user can only touch their own rows.
alter table public.my_profile    enable row level security;
alter table public.people        enable row level security;
alter table public.accounts      enable row level security;
alter table public.flows         enable row level security;
alter table public.flow_openings enable row level security;
alter table public.transactions  enable row level security;

do $$
declare t text;
begin
  foreach t in array array['my_profile','people','accounts','flows','flow_openings','transactions'] loop
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- Finish a flow in one atomic step: close it, open the next one,
-- carry the account balances forward, and (optionally) carry open loans forward.
create or replace function public.finish_flow(
  p_flow      uuid,
  p_name      text,
  p_note      text,
  p_summary   jsonb,
  p_openings  jsonb,
  p_carry     jsonb
) returns uuid
language plpgsql
security invoker
as $$
declare
  nf uuid;
begin
  update public.flows
     set name = coalesce(nullif(p_name, ''), name),
         note = p_note,
         status = 'closed',
         closed_at = now(),
         summary = p_summary
   where id = p_flow and user_id = auth.uid() and status = 'open';
  if not found then
    raise exception 'That flow is not open.';
  end if;

  insert into public.flows(name) values ('New flow') returning id into nf;

  insert into public.flow_openings(flow_id, account_id, amount)
  select nf, (e->>'account_id')::uuid, (e->>'amount')::numeric
    from jsonb_array_elements(coalesce(p_openings, '[]'::jsonb)) e;

  insert into public.transactions(flow_id, kind, tx_date, amount, person_id, income_name, cat, due_date, note, carry)
  select nf, e->>'kind', (e->>'tx_date')::date, (e->>'amount')::numeric, (e->>'person_id')::uuid,
         e->>'income_name', e->>'cat', (e->>'due_date')::date, e->>'note', true
    from jsonb_array_elements(coalesce(p_carry, '[]'::jsonb)) e;

  return nf;
end;
$$;

grant execute on function public.finish_flow(uuid, text, text, jsonb, jsonb, jsonb) to authenticated;
