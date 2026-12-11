-- Developments → Budget: a payment (dev_expenses row) can be linked to the agreed budget line it pays. Same row, so it still counts once in the project's Spent.
alter table public.dev_expenses add column if not exists budget_item_id uuid references public.dev_budget_items(id) on delete set null;
create index if not exists dev_expenses_budget_item_idx on public.dev_expenses(budget_item_id);
notify pgrst, 'reload schema';
