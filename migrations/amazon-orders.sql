-- Finance -> Amazon Spending. Amazon order emails that arrive in a company's shared mailboxes (NOVOURQ: finance@thenovourq.com)
-- are turned into one row per order. Per company (business_id), same row security as news_locations, plus the view-only
-- restrictive policies. Rows are written by the server when a mailbox syncs; staff can only mark an order "don't count".
create table if not exists public.amazon_orders (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  order_no text not null,
  status text not null default 'ordered',       -- ordered, dispatched, out_for_delivery, delivered, payment_declined, cancelled
  items text,
  item_count integer not null default 1,
  total numeric(12,2),
  currency text not null default 'GBP',
  ordered_at timestamptz,
  last_event_at timestamptz,
  mailbox text,
  ignored boolean not null default false,        -- "Don't count": already logged elsewhere, or not company spend
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists amazon_orders_company_order_idx on public.amazon_orders (business_id, order_no);
create index if not exists amazon_orders_company_date_idx on public.amazon_orders (business_id, ordered_at desc);

-- One row per email already read, so an email is never counted twice.
create table if not exists public.amazon_order_events (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  message_id uuid not null unique,
  order_no text not null,
  kind text not null,
  at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists amazon_order_events_order_idx on public.amazon_order_events (business_id, order_no);

-- Alerts go out only for emails that arrive after the first read, so switching this on never floods the bell with old orders.
create table if not exists public.amazon_ingest_state (
  business_id uuid primary key,
  notify_from timestamptz not null default now()
);

do $$ declare t text; begin
  foreach t in array array['amazon_orders','amazon_order_events','amazon_ingest_state'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format($p$create policy %I on public.%I for all
      using ((auth.uid() = business_id) or (business_id in (select tm.user_id from team_members tm where tm.email = (auth.jwt() ->> 'email'))))
      with check ((auth.uid() = business_id) or (business_id in (select tm.user_id from team_members tm where tm.email = (auth.jwt() ->> 'email'))))$p$, t || '_owner_only', t);
    execute format('create policy view_only_ins on public.%I as restrictive for insert with check (not is_view_only())', t);
    execute format('create policy view_only_upd on public.%I as restrictive for update using (not is_view_only())', t);
    execute format('create policy view_only_del on public.%I as restrictive for delete using (not is_view_only())', t);
  end loop;
end $$;
notify pgrst, 'reload schema';
