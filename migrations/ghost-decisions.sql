-- Run in Supabase SQL Editor (project mzjsxrlgnthelwwtfkke). Already applied via MCP.
-- The Holy Ghost's recommendation on each waiting approval (decide, you tap). Same table, same per-company rules and RLS as ai_pending_actions.
alter table ai_pending_actions add column if not exists ghost_call text check (ghost_call in ('approve','reject','unsure'));
alter table ai_pending_actions add column if not exists ghost_reason text;
alter table ai_pending_actions add column if not exists ghost_at timestamptz;
