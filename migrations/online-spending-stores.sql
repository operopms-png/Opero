-- Finance -> Online Spending: orders from any store a company adds (Amazon is built in). Per company, same row security as the rest.
alter table public.amazon_orders add column if not exists store text not null default 'Amazon';
create unique index if not exists amazon_orders_company_store_order_idx on public.amazon_orders (business_id, store, order_no);
create table if not exists public.store_accounts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  name text not null,
  domains text[] not null default '{}',
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index if not exists store_accounts_company_name_idx on public.store_accounts (business_id, lower(name));
alter table public.store_accounts enable row level security;
create policy store_accounts_owner on public.store_accounts for all
  using ((auth.uid() = business_id) or (business_id in (select tm.user_id from team_members tm where tm.email = (auth.jwt() ->> 'email'))))
  with check ((auth.uid() = business_id) or (business_id in (select tm.user_id from team_members tm where tm.email = (auth.jwt() ->> 'email'))));
create policy view_only_ins on public.store_accounts as restrictive for insert with check (not is_view_only());
create policy view_only_upd on public.store_accounts as restrictive for update using (not is_view_only());
create policy view_only_del on public.store_accounts as restrictive for delete using (not is_view_only());
notify pgrst, 'reload schema';
