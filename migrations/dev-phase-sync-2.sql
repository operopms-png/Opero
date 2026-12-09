-- Handover and Procurement records can be tied to a checklist step by typing its number (dev_resolve_step).
-- Handover is two-way with its step. Procurement only shows on the step.
alter table public.dev_handover add column if not exists milestone_id uuid references public.dev_milestones(id) on delete set null, add column if not exists step_ref text;
alter table public.dev_procurement add column if not exists milestone_id uuid references public.dev_milestones(id) on delete set null, add column if not exists step_ref text;
-- function dev_resolve_step(), triggers dev_resolve_step on dev_planning, dev_designs, dev_site_assessments, dev_tenders, dev_insurance, dev_handover, dev_procurement,
-- dev_handover_to_step and dev_step_to_handover are applied on the live database (see the Supabase migration history for the exact SQL).
