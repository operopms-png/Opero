-- NOVOURQ Internal: which internal tabs a staff member may open (keys from lib/owner-tabs.ts: onboarding, revenue, cash, cyber, ai, audit, notes).
-- Set by the platform owner in Settings → Team Management. Empty or null = none. The owner's own login always sees everything.
-- team_members already has RLS (members read their own row; only the business owner/admin writes), so the column inherits it.
alter table public.team_members add column if not exists owner_tabs text[];
