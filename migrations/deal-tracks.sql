-- Saved deals get a type with its own stages: sublease, buy_mortgage, buy_cash, sell (lib/deal-stages.ts). Empty means "worked out from the deal".
alter table public.investment_deals add column if not exists track text;
notify pgrst, 'reload schema';
