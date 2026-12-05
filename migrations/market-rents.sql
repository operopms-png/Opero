-- Market Rents: rents entered by staff or taken from a lead, per company and country (JM, GB, US).
create table if not exists market_rents (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  parish text not null,
  area text,
  bedrooms numeric,
  furnished boolean,
  rent numeric not null,
  currency text not null default 'JMD',
  source text not null default 'manual',
  source_ref uuid,
  source_url text,
  observed_on date not null default current_date,
  notes text,
  created_by text,
  created_at timestamptz not null default now(),
  country text not null default 'JM'
);
alter table market_rents enable row level security;
do $$ begin
  create policy view_only_ins on market_rents as restrictive for insert with check (not is_view_only());
  create policy view_only_upd on market_rents as restrictive for update using (not is_view_only());
  create policy view_only_del on market_rents as restrictive for delete using (not is_view_only());
exception when duplicate_object then null; end $$;
