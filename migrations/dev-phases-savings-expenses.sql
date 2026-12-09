-- Development phases, savings and expenses, linked to each other.
-- A phase step is a dev_milestones row (the Checklist). Expenses attach to a step; savings are deposits per project.
alter table public.dev_milestones add column if not exists step_no text, add column if not exists owner text, add column if not exists quoted_cost numeric, add column if not exists sort_order int;

create table if not exists public.dev_savings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  project_id uuid not null references public.dev_projects(id) on delete cascade,
  amount numeric not null,
  saved_on date default current_date,
  note text,
  created_at timestamptz default now()
);
create table if not exists public.dev_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  project_id uuid not null references public.dev_projects(id) on delete cascade,
  milestone_id uuid references public.dev_milestones(id) on delete set null,
  phase text,
  description text not null,
  amount numeric not null,
  spent_on date default current_date,
  from_savings boolean not null default true,
  notes text,
  created_at timestamptz default now()
);
do $$ declare t text; begin
  foreach t in array array['dev_savings','dev_expenses'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t||'_owner_only', t);
    execute format($p$create policy %I on public.%I for all using ((auth.uid() = user_id) or (user_id in (select tm.user_id from team_members tm where tm.email = (auth.jwt() ->> 'email')))) with check ((auth.uid() = user_id) or (user_id in (select tm.user_id from team_members tm where tm.email = (auth.jwt() ->> 'email'))))$p$, t||'_owner_only', t);
    execute format('drop policy if exists view_only_ins on public.%I', t);
    execute format('create policy view_only_ins on public.%I as restrictive for insert with check (not is_view_only())', t);
    execute format('drop policy if exists view_only_upd on public.%I', t);
    execute format('create policy view_only_upd on public.%I as restrictive for update using (not is_view_only())', t);
    execute format('drop policy if exists view_only_del on public.%I', t);
    execute format('create policy view_only_del on public.%I as restrictive for delete using (not is_view_only())', t);
  end loop;
end $$;
notify pgrst, 'reload schema';
