-- Development projects: land size and total building size, in square feet.
alter table public.dev_projects add column if not exists land_size_sqft numeric, add column if not exists building_size_sqft numeric;
