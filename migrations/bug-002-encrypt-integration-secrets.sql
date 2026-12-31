-- BUG-002 proposed schema change. NOT RUN.
-- Adds columns used by the encrypted secret store. Run before deploying the code.
-- Does not encrypt existing values; scripts/encrypt-integration-secrets.mjs does that.

alter table public.integrations add column if not exists smoobu_webhook_token_hash text;
alter table public.integrations add column if not exists smoobu_webhook_token_enc text;
create unique index if not exists integrations_smoobu_webhook_token_hash_idx
  on public.integrations (smoobu_webhook_token_hash) where smoobu_webhook_token_hash is not null;

alter table public.wa_bridges add column if not exists secret_hash text;
alter table public.wa_bridges add column if not exists secret_enc text;
alter table public.wa_bridges alter column secret drop not null;
create unique index if not exists wa_bridges_secret_hash_idx
  on public.wa_bridges (secret_hash) where secret_hash is not null;

-- Stop signed-in browsers reading or writing secret columns directly.
-- Table-level SELECT is removed, then every non-secret column is granted back.
-- Column-only REVOKE does nothing while the role still has table-level SELECT.
do $$
declare
  cols text;
  secret_cols text[] := array[
    'pricelabs_api_key','smoobu_api_key','smoobu_api_secret','smoobu_webhook_token',
    'smoobu_webhook_token_hash','smoobu_webhook_token_enc','xero_access_token','xero_refresh_token'
  ];
begin
  select string_agg(quote_ident(column_name), ', ')
    into cols
    from information_schema.columns
   where table_schema = 'public' and table_name = 'integrations'
     and column_name <> all (secret_cols);
  execute 'revoke select, insert, update on public.integrations from anon, authenticated';
  if cols is not null then
    execute 'grant select (' || cols || ') on public.integrations to anon, authenticated';
    execute 'grant insert (' || cols || ') on public.integrations to anon, authenticated';
    execute 'grant update (' || cols || ') on public.integrations to anon, authenticated';
  end if;
end $$;

revoke select on public.wa_bridges from anon, authenticated;
revoke select on public.sms_connections from anon, authenticated;
revoke select on public.whatsapp_connections from anon, authenticated;
revoke select on public.social_accounts from anon, authenticated;
