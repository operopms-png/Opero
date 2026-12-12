-- Virtual Staging house style: one per company. A written brief plus up to 4 reference photos; chosen as "<name> house style" in the Style list.
create table if not exists public.house_styles (
  business_id uuid primary key,
  name text not null default 'House style',
  brief text not null default '',
  reference_urls text[] not null default '{}',
  updated_by text,
  updated_at timestamptz not null default now()
);
alter table public.house_styles enable row level security;
create policy house_styles_owner on public.house_styles for all
  using ((auth.uid() = business_id) or (business_id in (select tm.user_id from team_members tm where tm.email = (auth.jwt() ->> 'email'))))
  with check ((auth.uid() = business_id) or (business_id in (select tm.user_id from team_members tm where tm.email = (auth.jwt() ->> 'email'))));
create policy view_only_ins on public.house_styles as restrictive for insert with check (not is_view_only());
create policy view_only_upd on public.house_styles as restrictive for update using (not is_view_only());
create policy view_only_del on public.house_styles as restrictive for delete using (not is_view_only());
notify pgrst, 'reload schema';
