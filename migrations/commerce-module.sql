-- NOVOURQ Commerce (eBay dropshipping, NOVOURQ own company only; apply as Supabase migration commerce_module)
-- Access reuses fleet_access() and fleet_owner_id(): the platform owner and Admin / Co Founder staff get full access,
-- other staff view only unless set in Settings, Team Management; client companies get none.
-- Tables: commerce_suppliers (wholesale suppliers, plus one row for Amazon), commerce_products (what is listed, where it comes
-- from, cost, sell price, stock), commerce_orders (each eBay sale and its fulfilment), commerce_settings (pricing rules and the eBay connection state).
-- Nothing here stores eBay or supplier passwords: tokens belong in Netlify environment variables.

create table if not exists public.commerce_suppliers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  created_at timestamptz default now(),
  name text not null,
  kind text not null default 'Wholesale',            -- Wholesale | Amazon | Other
  website text,
  contact text,
  api_status text not null default 'Not connected',  -- Not connected | Connected | Manual only
  handling_days int,
  notes text
);

create table if not exists public.commerce_products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  title text not null,
  source_kind text not null default 'Wholesale',     -- Wholesale | Amazon, switchable per product
  supplier_id uuid references public.commerce_suppliers(id) on delete set null,
  source_ref text,                                   -- supplier SKU or Amazon ASIN
  source_url text,
  cost numeric not null default 0,                   -- what the supplier charges, delivered
  source_stock int,                                  -- null = unknown
  markup_pct numeric,                                -- null = use the default in commerce_settings
  sell_price numeric,
  ebay_fee_pct numeric,                              -- null = use the default
  ebay_item_id text,
  status text not null default 'Draft',              -- Draft | Listed | Paused | Out of stock | Ended
  last_synced timestamptz,
  notes text
);
create index if not exists commerce_products_supplier_idx on public.commerce_products(supplier_id);

create table if not exists public.commerce_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  created_at timestamptz default now(),
  ordered_on date default current_date,
  ebay_order_id text,
  product_id uuid references public.commerce_products(id) on delete set null,
  buyer text,
  quantity int not null default 1,
  sale_price numeric not null default 0,
  ebay_fees numeric not null default 0,
  supplier_cost numeric not null default 0,
  status text not null default 'To order',           -- To order | Ordered | Shipped | Delivered | Issue | Refunded
  supplier_order_ref text,
  tracking text,
  needs_review boolean not null default false,       -- refunds, disputes, price jumps: a person decides
  notes text,
  profit numeric generated always as (sale_price - ebay_fees - supplier_cost) stored
);
create index if not exists commerce_orders_product_idx on public.commerce_orders(product_id);

create table if not exists public.commerce_settings (
  user_id uuid primary key,
  default_markup_pct numeric not null default 30,
  default_ebay_fee_pct numeric not null default 13,
  min_profit numeric not null default 2,              -- products below this per sale are flagged
  auto_pause_out_of_stock boolean not null default true,
  auto_reprice boolean not null default false,
  auto_order boolean not null default false,          -- off until approved; AI never spends money without it
  max_auto_order_value numeric not null default 50,    -- above this a person approves
  ebay_status text not null default 'Not connected',
  updated_at timestamptz default now()
);

do $$
declare t text;
begin
  foreach t in array array['commerce_suppliers','commerce_products','commerce_orders','commerce_settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select using (fleet_access() = any (array[''view'',''full'']))', t || '_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format('create policy %I on public.%I for insert with check (fleet_access() = ''full'' and user_id = fleet_owner_id())', t || '_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    execute format('create policy %I on public.%I for update using (fleet_access() = ''full'') with check (fleet_access() = ''full'' and user_id = fleet_owner_id())', t || '_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete', t);
    execute format('create policy %I on public.%I for delete using (fleet_access() = ''full'')', t || '_delete', t);
  end loop;
end $$;
