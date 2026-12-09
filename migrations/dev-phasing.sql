-- Developments -> Checklist -> Suggested phasing.
-- One row per build stage of a project: which checklist phases it covers (phase_nos), the planned amount, and a short
-- note. Spent, steps done, status and "funded by savings" are never stored; they are worked out from dev_milestones,
-- dev_expenses and dev_savings so every number is counted once.
-- Per company (user_id), same row security as dev_savings, plus the view-only restrictive policies.
create table if not exists public.dev_phasing (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  project_id uuid not null references public.dev_projects(id) on delete cascade,
  sort_order integer not null default 0,
  name text not null,
  phase_nos integer[] not null default '{}',
  summary text,
  note text,
  planned numeric not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists dev_phasing_project_idx on public.dev_phasing (project_id, sort_order);
alter table public.dev_phasing enable row level security;
create policy dev_phasing_owner_only on public.dev_phasing for all
  using ((auth.uid() = user_id) or (user_id in (select tm.user_id from team_members tm where tm.email = (auth.jwt() ->> 'email'))))
  with check ((auth.uid() = user_id) or (user_id in (select tm.user_id from team_members tm where tm.email = (auth.jwt() ->> 'email'))));
create policy view_only_ins on public.dev_phasing as restrictive for insert with check (not is_view_only());
create policy view_only_upd on public.dev_phasing as restrictive for update using (not is_view_only());
create policy view_only_del on public.dev_phasing as restrictive for delete using (not is_view_only());
notify pgrst, 'reload schema';
