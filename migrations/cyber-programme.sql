-- Cyber Center security programme: the 22 security registers (risk, assets, access reviews, keys, backups, and so on) in one table.
-- Owner-only: RLS is on with no policies, so only the server (service role, behind the platform-owner check) can read or write.
-- Run in the Supabase SQL Editor, then: NOTIFY pgrst, 'reload schema';
create table if not exists cyber_register_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  register text not null,
  title text not null,
  status text not null default 'open',
  rating text,
  owner text,
  due date,
  notes text,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cyber_register_items_biz on cyber_register_items (business_id, register, created_at desc);
alter table cyber_register_items enable row level security;

NOTIFY pgrst, 'reload schema';
