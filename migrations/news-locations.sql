-- Real Estate Intelligence -> Market news. The four starting countries (United Kingdom, Jamaica, Dubai, United States)
-- are built in and are not stored. This table holds the extra countries a company adds for itself.
-- Per company (user_id), same row security as dev_phasing, plus the view-only restrictive policies.
create table if not exists public.news_locations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create unique index if not exists news_locations_company_name_idx on public.news_locations (user_id, lower(name));
alter table public.news_locations enable row level security;
create policy news_locations_owner_only on public.news_locations for all
  using ((auth.uid() = user_id) or (user_id in (select tm.user_id from team_members tm where tm.email = (auth.jwt() ->> 'email'))))
  with check ((auth.uid() = user_id) or (user_id in (select tm.user_id from team_members tm where tm.email = (auth.jwt() ->> 'email'))));
create policy view_only_ins on public.news_locations as restrictive for insert with check (not is_view_only());
create policy view_only_upd on public.news_locations as restrictive for update using (not is_view_only());
create policy view_only_del on public.news_locations as restrictive for delete using (not is_view_only());
notify pgrst, 'reload schema';
