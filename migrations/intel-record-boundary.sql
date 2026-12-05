-- Property Intelligence: outline traced by hand on the map (indicative, never a surveyed boundary).
alter table intel_records add column if not exists boundary jsonb;
