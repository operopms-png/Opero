-- Block Availability: whole apartment blocks that could be taken under a master lease, and their units.
create table if not exists block_listings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  country text not null default 'JM',
  name text not null,
  region text, area text, address text,
  units integer,
  rent_asked numeric,
  currency text not null default 'JMD',
  term_years numeric,
  bed_mix text,
  furnished boolean,
  owner_name text, owner_contact text,
  status text not null default 'draft',
  next_step text, notes text, source_url text, source_name text,
  dedupe_key text not null,
  found_by_ai boolean not null default false,
  lat double precision, lng double precision,
  assigned_to text,
  lead_id uuid, crm_contact_id uuid, head_lease_id uuid, intel_record_id uuid,
  first_seen_at timestamptz not null default now(),
  last_checked_at timestamptz, signed_at timestamptz,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists block_units (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  block_id uuid not null,
  label text not null,
  beds numeric,
  status text not null default 'free',
  rent numeric,
  updated_at timestamptz not null default now()
);
alter table block_listings enable row level security;
alter table block_units enable row level security;
do $$ begin
  create policy view_only_ins on block_listings as restrictive for insert with check (not is_view_only());
  create policy view_only_upd on block_listings as restrictive for update using (not is_view_only());
  create policy view_only_del on block_listings as restrictive for delete using (not is_view_only());
exception when duplicate_object then null; end $$;
