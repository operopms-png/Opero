-- NOVOURQ CYBER client portal: each client engagement can have ONE real sign-in (a Supabase login with role cyber_client)
-- that sees only that client's engagement. Run in the Supabase SQL Editor (after cyber-command.sql), then: NOTIFY pgrst, 'reload schema';
alter table cyber_engagements add column if not exists portal_user_id uuid;
alter table cyber_engagements add column if not exists portal_email text;
create index if not exists cyber_engagements_portal_user on cyber_engagements (portal_user_id) where portal_user_id is not null;

NOTIFY pgrst, 'reload schema';
