-- Virtual Staging: furnished versions of photos of empty rooms, kept per company and linked to the record they belong to
-- (a development unit or room, a client property, a saved deal). The photo itself lives in the pm-files bucket.
create table if not exists public.staged_images (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  ref_type text not null,
  ref_id text not null,
  ref_label text,
  source_url text not null,
  result_url text,
  style text,
  room_type text,
  audience text,
  note text,
  status text not null default 'done',
  error text,
  created_by text,
  created_at timestamptz not null default now()
);
create index if not exists staged_images_ref on public.staged_images (business_id, ref_type, ref_id, created_at desc);
alter table public.staged_images enable row level security;
create policy staged_images_owner on public.staged_images for all
  using ((auth.uid() = business_id) or (business_id in (select tm.user_id from team_members tm where tm.email = (auth.jwt() ->> 'email'))))
  with check ((auth.uid() = business_id) or (business_id in (select tm.user_id from team_members tm where tm.email = (auth.jwt() ->> 'email'))));
create policy view_only_ins on public.staged_images as restrictive for insert with check (not is_view_only());
create policy view_only_upd on public.staged_images as restrictive for update using (not is_view_only());
create policy view_only_del on public.staged_images as restrictive for delete using (not is_view_only());
notify pgrst, 'reload schema';
