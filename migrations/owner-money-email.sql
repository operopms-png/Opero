-- My Money -> Email receipts: the owner's own order receipts (Amazon, eBay, Etsy and any store they add) are read from
-- the owner's PRIVATE mailbox (kind 'private', owner named in Access) and logged as personal spending, once per order.
-- Nothing here is ever read from a shared company mailbox, and nothing is counted in any company's Finance.
alter table public.owner_money_settings add column if not exists email_receipts boolean not null default false;
alter table public.owner_money_settings add column if not exists extra_stores jsonb not null default '[]'::jsonb;
alter table public.owner_money_settings add column if not exists email_last_scan timestamptz;

create table if not exists public.owner_mail_seen (
  owner_email text not null,
  message_id text not null,
  seen_at timestamptz not null default now(),
  primary key (owner_email, message_id)
);

do $$ declare t text; begin
  foreach t in array array['owner_mail_seen'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy view_only_ins on public.%I as restrictive for insert with check (not is_view_only())', t);
    execute format('create policy view_only_upd on public.%I as restrictive for update using (not is_view_only())', t);
    execute format('create policy view_only_del on public.%I as restrictive for delete using (not is_view_only())', t);
  end loop;
end $$;
notify pgrst, 'reload schema';
