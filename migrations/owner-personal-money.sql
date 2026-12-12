-- Platform Owner -> My Money: the owner's own personal spending, debts and savings (private to the owner's login).
-- Rows belong to the owner's sign-in email, like platform_notes. Row security is ON with no open policy,
-- so only the server (service role, behind requireOwner) can read or write; restrictive view-only policies
-- follow the same pattern as every other table. Never counted in any company's Finance figures.
create table if not exists public.owner_spending (
  id uuid primary key default gen_random_uuid(),
  owner_email text not null,
  spent_on date not null default current_date,
  amount numeric(14,2) not null check (amount >= 0),
  currency text not null default 'GBP',
  category text not null default 'Other',
  merchant text, note text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists owner_spending_owner_date on public.owner_spending (owner_email, spent_on desc);

create table if not exists public.owner_money_settings (
  owner_email text primary key,
  base_currency text not null default 'GBP',
  monthly_budget numeric(14,2) check (monthly_budget is null or monthly_budget >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.owner_debts (
  id uuid primary key default gen_random_uuid(),
  owner_email text not null,
  name text not null, lender text,
  original_amount numeric(14,2) not null check (original_amount >= 0),
  balance numeric(14,2) not null check (balance >= 0),
  apr numeric(6,2) not null default 0 check (apr >= 0),
  min_payment numeric(14,2) not null default 0 check (min_payment >= 0),
  due_day int check (due_day is null or due_day between 1 and 31),
  currency text not null default 'GBP',
  note text, closed_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists owner_debts_owner on public.owner_debts (owner_email);

create table if not exists public.owner_debt_payments (
  id uuid primary key default gen_random_uuid(),
  owner_email text not null,
  debt_id uuid not null references public.owner_debts(id) on delete cascade,
  paid_on date not null default current_date,
  amount numeric(14,2) not null check (amount > 0),
  note text,
  created_at timestamptz not null default now()
);
create index if not exists owner_debt_payments_owner on public.owner_debt_payments (owner_email, paid_on desc);

create table if not exists public.owner_savings_goals (
  id uuid primary key default gen_random_uuid(),
  owner_email text not null,
  name text not null,
  target_amount numeric(14,2) check (target_amount is null or target_amount >= 0),
  currency text not null default 'GBP',
  target_date date, note text, closed_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists owner_savings_goals_owner on public.owner_savings_goals (owner_email);

create table if not exists public.owner_savings_entries (
  id uuid primary key default gen_random_uuid(),
  owner_email text not null,
  goal_id uuid not null references public.owner_savings_goals(id) on delete cascade,
  entry_date date not null default current_date,
  amount numeric(14,2) not null check (amount <> 0), -- positive = paid in, negative = taken out
  note text,
  created_at timestamptz not null default now()
);
create index if not exists owner_savings_entries_owner on public.owner_savings_entries (owner_email, entry_date desc);

do $$ declare t text; begin
  foreach t in array array['owner_spending','owner_money_settings','owner_debts','owner_debt_payments','owner_savings_goals','owner_savings_entries'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy view_only_ins on public.%I as restrictive for insert with check (not is_view_only())', t);
    execute format('create policy view_only_upd on public.%I as restrictive for update using (not is_view_only())', t);
    execute format('create policy view_only_del on public.%I as restrictive for delete using (not is_view_only())', t);
  end loop;
end $$;
notify pgrst, 'reload schema';
