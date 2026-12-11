-- Cyber Center self-protection: the sites NOVOURQ CYBER scans on itself, and one-alert-per-problem tracking.
-- Run after cyber-center.sql in the Supabase SQL Editor, then: NOTIFY pgrst, 'reload schema';
alter table cyber_events add column if not exists fingerprint text;
create index if not exists cyber_events_fp on cyber_events (business_id, fingerprint) where fingerprint is not null;

create table if not exists cyber_targets (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  label text not null,
  url text not null,
  kind text not null default 'website',
  active boolean not null default true,
  last_scan_at timestamptz,
  score integer,
  findings jsonb not null default '[]'::jsonb,
  state jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (business_id, url)
);
alter table cyber_targets enable row level security;

NOTIFY pgrst, 'reload schema';
