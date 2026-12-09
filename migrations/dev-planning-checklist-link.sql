-- Planning & Approvals is linked to the phase checklist. An approval can point at the checklist step it belongs to;
-- ticking the step marks the approval Approved, and approving it ticks the step. One real thing, counted once.
alter table public.dev_planning add column if not exists milestone_id uuid references public.dev_milestones(id) on delete set null;
alter table public.dev_planning add column if not exists step_ref text;

create or replace function public.dev_planning_to_step() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.milestone_id is not null and new.status is distinct from old.status then
    if new.status in ('Approved','Approved with conditions') then
      update public.dev_milestones set status = 'completed' where id = new.milestone_id and status <> 'completed';
    elsif old.status in ('Approved','Approved with conditions') then
      update public.dev_milestones set status = 'pending' where id = new.milestone_id and status = 'completed';
    end if;
  end if;
  return new;
end $$;
create or replace function public.dev_step_to_planning() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    if new.status = 'completed' then
      update public.dev_planning set status = 'Approved' where milestone_id = new.id and status not in ('Approved','Approved with conditions');
    elsif old.status = 'completed' then
      update public.dev_planning set status = 'Submitted' where milestone_id = new.id and status in ('Approved','Approved with conditions');
    end if;
  end if;
  return new;
end $$;
drop trigger if exists dev_planning_to_step on public.dev_planning;
create trigger dev_planning_to_step after update of status on public.dev_planning for each row execute function public.dev_planning_to_step();
drop trigger if exists dev_step_to_planning on public.dev_milestones;
create trigger dev_step_to_planning after update of status on public.dev_milestones for each row execute function public.dev_step_to_planning();
notify pgrst, 'reload schema';
