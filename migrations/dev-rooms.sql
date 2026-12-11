-- Developments -> Rooms: the rooms of a house project (e.g. the 4 downstairs bedrooms of Porus Trinity Heights).
-- Spend per room is just dev_expenses rows with a room_id, so it counts once in the project's Spent. Diagrams are dev_documents rows with a room_id.
create table if not exists public.dev_rooms (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  project_id uuid not null references public.dev_projects(id) on delete cascade,
  name text not null,
  kind text not null default 'Bedroom',
  floor text default 'Downstairs',
  budget numeric,
  notes text,
  sort_order int default 0,
  created_at timestamptz default now()
);
alter table public.dev_expenses add column if not exists room_id uuid references public.dev_rooms(id) on delete set null;
alter table public.dev_documents add column if not exists room_id uuid references public.dev_rooms(id) on delete set null;
create index if not exists dev_expenses_room_idx on public.dev_expenses(room_id);
create index if not exists dev_documents_room_idx on public.dev_documents(room_id);
alter table public.dev_rooms enable row level security;
drop policy if exists dev_rooms_owner_only on public.dev_rooms;
create policy dev_rooms_owner_only on public.dev_rooms for all
  using ((auth.uid() = user_id) or (user_id in (select tm.user_id from team_members tm where tm.email = (auth.jwt() ->> 'email'))))
  with check ((auth.uid() = user_id) or (user_id in (select tm.user_id from team_members tm where tm.email = (auth.jwt() ->> 'email'))));
drop policy if exists view_only_ins on public.dev_rooms;
create policy view_only_ins on public.dev_rooms as restrictive for insert with check (not is_view_only());
drop policy if exists view_only_upd on public.dev_rooms;
create policy view_only_upd on public.dev_rooms as restrictive for update using (not is_view_only());
drop policy if exists view_only_del on public.dev_rooms;
create policy view_only_del on public.dev_rooms as restrictive for delete using (not is_view_only());
notify pgrst, 'reload schema';
