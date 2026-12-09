-- Calendar link: one private, secret token per company so booked meetings can be
-- subscribed to from Google Calendar, Outlook or any calendar app (read-only .ics feed).
-- Only the server (service role) reads this table: the token is the secret, so no
-- public policy is granted. The view-only restrictive policies match the other tables.
create table if not exists public.calendar_feed_tokens (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null unique,
  token text not null unique,
  created_at timestamptz not null default now()
);
alter table public.calendar_feed_tokens enable row level security;
drop policy if exists view_only_ins on public.calendar_feed_tokens;
drop policy if exists view_only_upd on public.calendar_feed_tokens;
drop policy if exists view_only_del on public.calendar_feed_tokens;
create policy view_only_ins on public.calendar_feed_tokens as restrictive for insert with check (not is_view_only());
create policy view_only_upd on public.calendar_feed_tokens as restrictive for update using (not is_view_only());
create policy view_only_del on public.calendar_feed_tokens as restrictive for delete using (not is_view_only());
notify pgrst, 'reload schema';
