-- Cyber Center (Platform Owner): NOVOURQ CYBER's own security events, traffic, log storage and signed-scope register.
-- Owner-only: RLS is on with no policies, so only the server (service role, behind the platform-owner check) can read or write.
-- Run in the Supabase SQL Editor, then run: NOTIFY pgrst, 'reload schema';

create table if not exists cyber_events (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  occurred_at timestamptz not null default now(),
  kind text not null default 'other',
  severity text not null default 'low',
  status text not null default 'open',
  title text not null,
  detail text,
  client text,
  asset text,
  src_ip text,
  src_country text,
  src_lat double precision,
  src_lon double precision,
  dst_country text,
  dst_lat double precision,
  dst_lon double precision,
  count integer not null default 1,
  source text not null default 'manual',
  handled_by text,
  handled_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists cyber_events_biz_time on cyber_events (business_id, occurred_at desc);
alter table cyber_events enable row level security;

create table if not exists cyber_metrics (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  bucket timestamptz not null,
  inbound_gbps numeric not null default 0,
  outbound_gbps numeric not null default 0,
  unique (business_id, bucket)
);
create index if not exists cyber_metrics_biz_time on cyber_metrics (business_id, bucket desc);
alter table cyber_metrics enable row level security;

create table if not exists cyber_log_storage (
  business_id uuid primary key,
  used_tb numeric not null default 0,
  total_tb numeric not null default 0,
  compression_pct numeric,
  updated_at timestamptz not null default now()
);
alter table cyber_log_storage enable row level security;

create table if not exists cyber_engagements (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  client text not null,
  scope text not null,
  signed_at date,
  expires_at date,
  status text not null default 'active',
  created_at timestamptz not null default now()
);
create index if not exists cyber_engagements_biz on cyber_engagements (business_id, created_at desc);
alter table cyber_engagements enable row level security;

NOTIFY pgrst, 'reload schema';
