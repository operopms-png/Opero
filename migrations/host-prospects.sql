-- Host outreach (Landlord Leads → Host outreach): public Airbnb hosts staff want to offer management to.
-- One row per host, per company. Nothing is sent from here; staff send the drafted message themselves.
create table if not exists public.host_prospects (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  host_name text not null,
  listing_url text,
  area text,
  listing_notes text,
  weakness text,
  draft text,
  route text not null default 'Airbnb message',
  contact text,
  status text not null default 'new',
  crm_contact_id uuid,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists host_prospects_business_idx on public.host_prospects (business_id, status);
alter table public.host_prospects enable row level security;
drop policy if exists host_prospects_owner on public.host_prospects;
create policy host_prospects_owner on public.host_prospects for all
  using ((auth.uid() = business_id) or (business_id in (select tm.user_id from team_members tm where tm.email = (auth.jwt() ->> 'email'))))
  with check ((auth.uid() = business_id) or (business_id in (select tm.user_id from team_members tm where tm.email = (auth.jwt() ->> 'email'))));
drop policy if exists view_only_ins on public.host_prospects; create policy view_only_ins on public.host_prospects as restrictive for insert with check (not is_view_only());
drop policy if exists view_only_upd on public.host_prospects; create policy view_only_upd on public.host_prospects as restrictive for update using (not is_view_only());
drop policy if exists view_only_del on public.host_prospects; create policy view_only_del on public.host_prospects as restrictive for delete using (not is_view_only());
notify pgrst, 'reload schema';
