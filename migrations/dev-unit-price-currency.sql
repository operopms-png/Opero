-- Each development unit has its own sale-price currency (US$ for Renegade Tower). NULL = the company's own currency.
alter table public.dev_units add column if not exists price_currency text;
-- New unit statuses "Planned" and "Under construction" need no schema change (status is free text).
