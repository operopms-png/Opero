-- Platform Owner -> Cyber Center -> Properties: a security checklist per real unit (short stay or tenancy).
-- Owner only, like the other Cyber tables: row security is on with no policies, so only the server (service role,
-- behind requireOwner) can read or write. A unit is never copied: unit_ref points at the existing record
-- (properties.id for short stays, pm_units.id for tenancies). Bookings, leases, tenants and owners are read live.
create table if not exists public.cyber_unit_security (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  unit_kind text not null check (unit_kind in ('property','pm_unit')),
  unit_ref uuid not null,
  stay_type text not null default 'short_stay' check (stay_type in ('short_stay','tenancy','mixed')),
  notes text,
  created_at timestamptz not null default now(),
  unique (business_id, unit_kind, unit_ref)
);
create table if not exists public.cyber_unit_checks (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  unit_id uuid not null references public.cyber_unit_security(id) on delete cascade,
  key text not null,
  status text not null default 'open' check (status in ('ok','open','na')),
  note text,
  checked_at timestamptz,
  task_id uuid,
  created_at timestamptz not null default now(),
  unique (unit_id, key)
);
create index if not exists cyber_unit_security_biz on public.cyber_unit_security (business_id, created_at desc);
create index if not exists cyber_unit_checks_unit on public.cyber_unit_checks (unit_id);
alter table public.cyber_unit_security enable row level security;
alter table public.cyber_unit_checks enable row level security;
notify pgrst, 'reload schema';
