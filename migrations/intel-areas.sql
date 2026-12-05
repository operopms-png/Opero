-- Areas (Real Estate Intelligence → Areas): per company, with the data source and date held beside each figure.
create table if not exists intel_areas (
  id uuid primary key default gen_random_uuid(), business_id uuid not null, parish text not null, name text not null,
  households numeric, households_source text, households_on date,
  booked_busy numeric, booked_low numeric, booked_source text, booked_on date,
  damaged_buildings numeric, damage_source text, damage_on date,
  near_beach boolean, near_airport boolean, near_hospital boolean, monthly_booked jsonb, notes text,
  created_by text, created_at timestamptz default now(), updated_at timestamptz default now(), unique (business_id, parish, name));
create table if not exists intel_area_sources (
  id uuid primary key default gen_random_uuid(), business_id uuid not null, name text not null, covers text, loaded_on date, url text,
  created_at timestamptz default now(), unique (business_id, name));
-- RLS: enabled with the view-only restrictive insert/update/delete policies on both tables (as block_listings).
