-- Development units: one photo or render per unit, shown on the unit row (Developments -> Projects -> Units).
alter table public.dev_units add column if not exists image_url text;
