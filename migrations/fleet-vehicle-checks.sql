-- Fleet and Rides: Vehicle checks (applied via Supabase migration fleet_vehicle_checks). NOVOURQ own company only.
-- One row per check done on a car; the latest result per check counts. Same policies as the other fleet tables:
-- select for view or full, insert/update/delete for full only, rows must belong to fleet_owner_id().
create table if not exists public.fleet_vehicle_checks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  created_at timestamptz default now(),
  vehicle_id uuid references public.fleet_vehicles(id) on delete cascade,
  check_type text not null default 'Auto Data Jamaica E-History',
  status text not null default 'Not yet checked',
  checked_on date,
  reference text,
  report_url text,
  notes text
);
create index if not exists fleet_vehicle_checks_vehicle_idx on public.fleet_vehicle_checks(vehicle_id);
alter table public.fleet_vehicle_checks enable row level security;
create policy fleet_vehicle_checks_select on public.fleet_vehicle_checks for select using (fleet_access() = any (array['view','full']));
create policy fleet_vehicle_checks_insert on public.fleet_vehicle_checks for insert with check (fleet_access() = 'full' and user_id = fleet_owner_id());
create policy fleet_vehicle_checks_update on public.fleet_vehicle_checks for update using (fleet_access() = 'full') with check (fleet_access() = 'full' and user_id = fleet_owner_id());
create policy fleet_vehicle_checks_delete on public.fleet_vehicle_checks for delete using (fleet_access() = 'full');
