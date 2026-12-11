-- NOVOURQ CYBER command: client engagements get a type, fee, billing, CRM link and a shareable client report;
-- each engagement gets findings (with fixes) and work items. Owner-only tables: RLS on, no policies (server only).
-- Run in the Supabase SQL Editor (after cyber-center.sql), then: NOTIFY pgrst, 'reload schema';
alter table cyber_engagements add column if not exists kind text not null default 'monitoring';
alter table cyber_engagements add column if not exists fee numeric;
alter table cyber_engagements add column if not exists billing text not null default 'one_off';
alter table cyber_engagements add column if not exists currency text not null default 'GBP';
alter table cyber_engagements add column if not exists crm_contact_id uuid;
alter table cyber_engagements add column if not exists report_token text;
alter table cyber_engagements add column if not exists report_on boolean not null default false;
create unique index if not exists cyber_engagements_token on cyber_engagements (report_token) where report_token is not null;

create table if not exists cyber_engagement_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  engagement_id uuid not null,
  kind text not null default 'finding',      -- finding | work
  title text not null,
  detail text,
  severity text,                              -- findings: low | medium | high | critical
  remediation text,                           -- findings: how it gets fixed
  status text not null default 'open',        -- findings: open | fixed | accepted; work: open | in_progress | done
  due date,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cyber_engagement_items_eng on cyber_engagement_items (business_id, engagement_id, created_at desc);
alter table cyber_engagement_items enable row level security;

NOTIFY pgrst, 'reload schema';
