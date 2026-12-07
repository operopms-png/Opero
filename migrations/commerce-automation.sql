-- NOVOURQ Commerce automation (apply as Supabase migration commerce_automation). Adds what the sync engine needs.
alter table public.commerce_suppliers add column if not exists feed_url text;       -- JSON or CSV feed with sku, price, stock
alter table public.commerce_suppliers add column if not exists order_method text not null default 'Manual'; -- Manual | Email | API
alter table public.commerce_products add column if not exists ebay_category_id text;
alter table public.commerce_products add column if not exists ebay_offer_id text;
alter table public.commerce_products add column if not exists description text;
alter table public.commerce_products add column if not exists image_urls text;      -- one link per line
alter table public.commerce_products add column if not exists listed_quantity int;
alter table public.commerce_orders add column if not exists ebay_line_item_id text;
alter table public.commerce_orders add column if not exists ship_to jsonb;
alter table public.commerce_orders add column if not exists carrier text;
alter table public.commerce_orders add column if not exists tracking_pushed boolean not null default false;
create unique index if not exists commerce_orders_ebay_order_uq on public.commerce_orders(user_id, ebay_order_id) where ebay_order_id is not null;

create table if not exists public.commerce_sync_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  created_at timestamptz default now(),
  kind text not null,            -- Listing | Price | Stock | Order | Tracking | Error
  product_id uuid references public.commerce_products(id) on delete set null,
  order_id uuid references public.commerce_orders(id) on delete set null,
  ok boolean not null default true,
  message text
);
create index if not exists commerce_sync_log_created_idx on public.commerce_sync_log(user_id, created_at desc);
alter table public.commerce_sync_log enable row level security;
drop policy if exists commerce_sync_log_select on public.commerce_sync_log;
create policy commerce_sync_log_select on public.commerce_sync_log for select using (fleet_access() = any (array['view','full']));
-- Only the sync engine (service role) writes the log; no insert, update or delete policy for people.
