-- Payout Projector: one row per company holding the fee it charges, plus the projection saved on each Landlord Lead.
create table if not exists payout_projector_settings (
  business_id uuid primary key,
  enabled boolean not null default true,
  fee_mode text not null default 'flat',
  fee_percent numeric,
  fee_flat_gbp numeric,
  updated_at timestamptz default now()
);
alter table payout_projector_settings enable row level security;
alter table landlord_estimates add column if not exists projection jsonb;
-- Same view-only restrictive policies as the other company tables.
do $$ begin
  create policy view_only_ins on payout_projector_settings as restrictive for insert with check (not is_view_only());
  create policy view_only_upd on payout_projector_settings as restrictive for update using (not is_view_only());
  create policy view_only_del on payout_projector_settings as restrictive for delete using (not is_view_only());
exception when duplicate_object then null; end $$;
