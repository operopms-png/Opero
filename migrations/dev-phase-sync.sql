-- Phase steps drive the records they belong to, and the records drive the steps. One real thing, counted once.
-- Design, Site Assessments, Tenders, Insurance: a record can point at its checklist step (two-way).
-- Construction Schedule: each build phase has a work package whose progress follows its steps.
-- Project status moves forward by itself as phases complete (never backwards).
alter table public.dev_designs add column if not exists milestone_id uuid references public.dev_milestones(id) on delete set null, add column if not exists step_ref text;
alter table public.dev_site_assessments add column if not exists milestone_id uuid references public.dev_milestones(id) on delete set null, add column if not exists step_ref text;
alter table public.dev_tenders add column if not exists milestone_id uuid references public.dev_milestones(id) on delete set null, add column if not exists step_ref text;
alter table public.dev_insurance add column if not exists milestone_id uuid references public.dev_milestones(id) on delete set null, add column if not exists step_ref text;
alter table public.dev_work_packages add column if not exists phase text;

create or replace function public.dev_record_to_step() returns trigger language plpgsql security definer set search_path = public as $$
declare done text[] := string_to_array(TG_ARGV[0], ',');
begin
  if new.milestone_id is not null and new.status is distinct from old.status then
    if new.status = any(done) then
      update public.dev_milestones set status = 'completed' where id = new.milestone_id and status <> 'completed';
    elsif old.status = any(done) then
      update public.dev_milestones set status = 'pending' where id = new.milestone_id and status = 'completed';
    end if;
  end if;
  return new;
end $$;

create or replace function public.dev_step_to_record() returns trigger language plpgsql security definer set search_path = public as $$
declare tbl text := TG_ARGV[0]; done_set text := TG_ARGV[1]; revert text := TG_ARGV[2]; done text[] := string_to_array(TG_ARGV[3], ',');
begin
  if new.status is distinct from old.status then
    if new.status = 'completed' then
      if tbl = 'dev_tenders' then
        update public.dev_tenders set status = case when kind = 'Agreement' then 'Signed' else 'Awarded' end where milestone_id = new.id and not (status = any(done));
      else
        execute format('update public.%I set status = $1 where milestone_id = $2 and not (status = any($3))', tbl) using done_set, new.id, done;
      end if;
    elsif old.status = 'completed' then
      execute format('update public.%I set status = $1 where milestone_id = $2 and status = any($3)', tbl) using revert, new.id, done;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists dev_designs_to_step on public.dev_designs;
create trigger dev_designs_to_step after update of status on public.dev_designs for each row execute function public.dev_record_to_step('Approved');
drop trigger if exists dev_site_to_step on public.dev_site_assessments;
create trigger dev_site_to_step after update of status on public.dev_site_assessments for each row execute function public.dev_record_to_step('Done');
drop trigger if exists dev_tenders_to_step on public.dev_tenders;
create trigger dev_tenders_to_step after update of status on public.dev_tenders for each row execute function public.dev_record_to_step('Awarded,Signed');
drop trigger if exists dev_insurance_to_step on public.dev_insurance;
create trigger dev_insurance_to_step after update of status on public.dev_insurance for each row execute function public.dev_record_to_step('Active');

drop trigger if exists dev_step_to_designs on public.dev_milestones;
create trigger dev_step_to_designs after update of status on public.dev_milestones for each row execute function public.dev_step_to_record('dev_designs','Approved','Issued for review','Approved');
drop trigger if exists dev_step_to_site on public.dev_milestones;
create trigger dev_step_to_site after update of status on public.dev_milestones for each row execute function public.dev_step_to_record('dev_site_assessments','Done','Planned','Done');
drop trigger if exists dev_step_to_tenders on public.dev_milestones;
create trigger dev_step_to_tenders after update of status on public.dev_milestones for each row execute function public.dev_step_to_record('dev_tenders','Awarded','Evaluating','Awarded,Signed');
drop trigger if exists dev_step_to_insurance on public.dev_milestones;
create trigger dev_step_to_insurance after update of status on public.dev_milestones for each row execute function public.dev_step_to_record('dev_insurance','Active','Pending','Active');

-- Construction Schedule: progress of a build-phase work package follows its steps; completing the package ticks its steps
create or replace function public.dev_step_to_workpackage() returns trigger language plpgsql security definer set search_path = public as $$
declare tot int; dn int;
begin
  if new.status is distinct from old.status and new.phase is not null then
    select count(*), count(*) filter (where status = 'completed') into tot, dn from public.dev_milestones where project_id = new.project_id and phase = new.phase;
    if tot > 0 then
      update public.dev_work_packages w set
        percent_complete = round(100.0 * dn / tot),
        status = case when dn = tot then 'Complete' when dn = 0 then 'Not started' when w.status = 'Delayed' then 'Delayed' else 'In progress' end
      where w.project_id = new.project_id and w.phase = new.phase
        and (w.percent_complete is distinct from round(100.0 * dn / tot) or w.status is distinct from case when dn = tot then 'Complete' when dn = 0 then 'Not started' when w.status = 'Delayed' then 'Delayed' else 'In progress' end);
    end if;
  end if;
  return new;
end $$;
create or replace function public.dev_workpackage_to_steps() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.phase is not null and new.status = 'Complete' and old.status is distinct from 'Complete' then
    update public.dev_milestones set status = 'completed' where project_id = new.project_id and phase = new.phase and status <> 'completed';
  end if;
  return new;
end $$;
drop trigger if exists dev_step_to_workpackage on public.dev_milestones;
create trigger dev_step_to_workpackage after update of status on public.dev_milestones for each row execute function public.dev_step_to_workpackage();
drop trigger if exists dev_workpackage_to_steps on public.dev_work_packages;
create trigger dev_workpackage_to_steps after update of status on public.dev_work_packages for each row execute function public.dev_workpackage_to_steps();

-- Project status moves forward as phases complete: any step in 1-5 done = planning; all of 6 done = approved;
-- any step in 9-14 done = active; all of 15 done = completed. Never moves backwards, never touches on_hold or archived.
create or replace function public.dev_step_to_project() returns trigger language plpgsql security definer set search_path = public as $$
declare cur text; cur_rank int; tgt int := 0; n int;
begin
  if new.status = 'completed' and new.status is distinct from old.status and new.phase ~ '^[0-9]+\.' then
    select status into cur from public.dev_projects where id = new.project_id;
    cur_rank := case cur when 'proposed' then 0 when 'planning' then 1 when 'approved' then 2 when 'active' then 3 when 'completed' then 4 else null end;
    if cur_rank is null then return new; end if;
    n := split_part(new.phase, '.', 1)::int;
    if n between 1 and 5 then tgt := 1; end if;
    if n between 9 and 14 then tgt := 3; end if;
    if n = 6 and not exists (select 1 from public.dev_milestones where project_id = new.project_id and phase = new.phase and status <> 'completed') then tgt := 2; end if;
    if n = 15 and not exists (select 1 from public.dev_milestones where project_id = new.project_id and phase = new.phase and status <> 'completed') then tgt := 4; end if;
    if tgt > cur_rank then
      update public.dev_projects set status = case tgt when 1 then 'planning' when 2 then 'approved' when 3 then 'active' else 'completed' end where id = new.project_id;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists dev_step_to_project on public.dev_milestones;
create trigger dev_step_to_project after update of status on public.dev_milestones for each row execute function public.dev_step_to_project();
notify pgrst, 'reload schema';
