-- AI Call Line: fix-up and Departments. Applied to project mzjsxrlgnthelwwtfkke.
--
-- The earlier migration add-retell-calls-portal.sql was never run, so retell_agent_map and call_followups did not exist,
-- phone_calls had no policies, and phone_calls.business_id was text (nothing could be matched to a company). This does
-- all of that properly and adds the editable Departments list. Safe to re-run.

-- 1. phone_calls: business_id must be a uuid to match the company. Every existing row is null, so nothing is lost.
alter table public.phone_calls alter column business_id type uuid using nullif(business_id, '')::uuid;
alter table public.phone_calls add column if not exists department text;
create index if not exists idx_phone_calls_business_id on public.phone_calls (business_id, created_at desc);

-- 2. Which Retell agent / number belongs to which company.
create table if not exists public.retell_agent_map (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  agent_id text,
  to_number text,
  label text,
  created_at timestamptz not null default now()
);
create unique index if not exists retell_agent_map_agent_id_key on public.retell_agent_map (agent_id) where agent_id is not null;
create unique index if not exists retell_agent_map_to_number_key on public.retell_agent_map (to_number) where to_number is not null;
create index if not exists idx_retell_agent_map_business_id on public.retell_agent_map (business_id);

-- 3. AI follow-ups recorded against a call.
create table if not exists public.call_followups (
  id uuid primary key default gen_random_uuid(),
  call_id text references public.phone_calls(call_id) on delete cascade,
  business_id uuid,
  kind text not null default 'note',
  body text not null default '',
  status text not null default 'open',
  pending_action_id uuid,
  created_by text,
  created_at timestamptz not null default now()
);
create index if not exists idx_call_followups_call_id on public.call_followups (call_id);
create index if not exists idx_call_followups_business_id on public.call_followups (business_id, created_at desc);

-- 4. The company's own departments (Reception, Development, Property Management...). Edited on the AI Call Line page.
create table if not exists public.call_departments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  name text not null,
  extension text,
  phone text,
  handles text,
  is_default boolean not null default false,
  active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists call_departments_name_key on public.call_departments (business_id, lower(name));
create unique index if not exists call_departments_one_default on public.call_departments (business_id) where is_default;
create index if not exists idx_call_departments_business_id on public.call_departments (business_id, sort_order);

-- 5. Row security, the same pattern as the rest of the portal, including the view-only restrictive policies.
alter table public.phone_calls enable row level security;
alter table public.retell_agent_map enable row level security;
alter table public.call_followups enable row level security;
alter table public.call_departments enable row level security;

drop policy if exists "team reads own calls" on public.phone_calls;
create policy "team reads own calls" on public.phone_calls for select using (
  business_id = auth.uid() or business_id in (select tm.user_id from team_members tm where tm.email = (auth.jwt() ->> 'email')));
drop policy if exists "team updates own call status" on public.phone_calls;
create policy "team updates own call status" on public.phone_calls for update using (
  business_id = auth.uid() or business_id in (select tm.user_id from team_members tm where tm.email = (auth.jwt() ->> 'email'))
) with check (
  business_id = auth.uid() or business_id in (select tm.user_id from team_members tm where tm.email = (auth.jwt() ->> 'email')));
drop policy if exists view_only_upd on public.phone_calls;
create policy view_only_upd on public.phone_calls as restrictive for update using (not is_view_only());

-- Connecting a Retell agent or number decides where calls land, so admins only.
drop policy if exists "admins manage retell agent map" on public.retell_agent_map;
create policy "admins manage retell agent map" on public.retell_agent_map for all using (
  business_id = auth.uid() or business_id in (select my_admin_business_ids())
) with check (
  business_id = auth.uid() or business_id in (select my_admin_business_ids()));
drop policy if exists view_only_ins on public.retell_agent_map;
drop policy if exists view_only_upd on public.retell_agent_map;
drop policy if exists view_only_del on public.retell_agent_map;
create policy view_only_ins on public.retell_agent_map as restrictive for insert with check (not is_view_only());
create policy view_only_upd on public.retell_agent_map as restrictive for update using (not is_view_only());
create policy view_only_del on public.retell_agent_map as restrictive for delete using (not is_view_only());

drop policy if exists "team manages call followups" on public.call_followups;
create policy "team manages call followups" on public.call_followups for all using (
  business_id = auth.uid() or business_id in (select tm.user_id from team_members tm where tm.email = (auth.jwt() ->> 'email'))
) with check (
  business_id = auth.uid() or business_id in (select tm.user_id from team_members tm where tm.email = (auth.jwt() ->> 'email')));
drop policy if exists view_only_ins on public.call_followups;
drop policy if exists view_only_upd on public.call_followups;
drop policy if exists view_only_del on public.call_followups;
create policy view_only_ins on public.call_followups as restrictive for insert with check (not is_view_only());
create policy view_only_upd on public.call_followups as restrictive for update using (not is_view_only());
create policy view_only_del on public.call_followups as restrictive for delete using (not is_view_only());

drop policy if exists "team manages call departments" on public.call_departments;
create policy "team manages call departments" on public.call_departments for all using (
  business_id = auth.uid() or business_id in (select tm.user_id from team_members tm where tm.email = (auth.jwt() ->> 'email'))
) with check (
  business_id = auth.uid() or business_id in (select tm.user_id from team_members tm where tm.email = (auth.jwt() ->> 'email')));
drop policy if exists view_only_ins on public.call_departments;
drop policy if exists view_only_upd on public.call_departments;
drop policy if exists view_only_del on public.call_departments;
create policy view_only_ins on public.call_departments as restrictive for insert with check (not is_view_only());
create policy view_only_upd on public.call_departments as restrictive for update using (not is_view_only());
create policy view_only_del on public.call_departments as restrictive for delete using (not is_view_only());

-- 6. Connecting a number attaches that number's earlier calls that had no company yet.
create or replace function public.retell_map_backfill() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.to_number is not null then
    update public.phone_calls set business_id = new.business_id where business_id is null and to_number = new.to_number;
  end if;
  return new;
end $$;
drop trigger if exists trg_retell_map_backfill on public.retell_agent_map;
create trigger trg_retell_map_backfill after insert or update of to_number on public.retell_agent_map for each row execute function public.retell_map_backfill();

notify pgrst, 'reload schema';
