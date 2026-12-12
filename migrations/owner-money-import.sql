-- My Money statement import: each imported spending row remembers a de-duplication key, the import it came from
-- and the card/account label, so the same statement can be uploaded twice without double counting, and one
-- whole import can be undone. Existing RLS on owner_spending is unchanged (server/service role only).
alter table public.owner_spending add column if not exists import_key text;
alter table public.owner_spending add column if not exists import_batch text;
alter table public.owner_spending add column if not exists source text;
-- Plain (non-partial) unique index so an upsert can ignore duplicates; rows added by hand have a null key,
-- and nulls never clash.
create unique index if not exists owner_spending_import_key_uq on public.owner_spending (owner_email, import_key);
create index if not exists owner_spending_import_batch_idx on public.owner_spending (owner_email, import_batch);
notify pgrst, 'reload schema';
