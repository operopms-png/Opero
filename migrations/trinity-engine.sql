-- The Holy Trinity always-on engine: Pause All + caps, patterns it spotted, cases it worked, lessons it learned.
CREATE TABLE IF NOT EXISTS trinity_settings (
  business_id UUID PRIMARY KEY,
  paused BOOLEAN NOT NULL DEFAULT false,
  paused_by TEXT, paused_at TIMESTAMPTZ,
  auto_daily_cap INT NOT NULL DEFAULT 40 CHECK (auto_daily_cap BETWEEN 0 AND 500),
  analyst_daily_cap INT NOT NULL DEFAULT 20 CHECK (analyst_daily_cap BETWEEN 0 AND 200),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS trinity_signals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL,
  kind TEXT NOT NULL,
  subject_key TEXT NOT NULL,
  title TEXT NOT NULL,
  detail TEXT,
  evidence JSONB NOT NULL DEFAULT '{}',
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info','watch','act')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','dismissed','resolved')),
  first_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
  dismissed_by TEXT,
  UNIQUE (business_id, kind, subject_key)
);
CREATE TABLE IF NOT EXISTS trinity_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL,
  signal_id UUID,
  title TEXT NOT NULL,
  agent_key TEXT,
  steps JSONB NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','waiting','closed')),
  action_id UUID,
  outcome TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS trinity_lessons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL,
  agent_key TEXT NOT NULL,
  lesson TEXT NOT NULL,
  evidence JSONB NOT NULL DEFAULT '{}',
  source TEXT NOT NULL DEFAULT 'outcomes',
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (business_id, agent_key, lesson)
);
CREATE INDEX IF NOT EXISTS trinity_signals_biz ON trinity_signals (business_id, status, last_seen DESC);
CREATE INDEX IF NOT EXISTS trinity_cases_biz ON trinity_cases (business_id, created_at DESC);
CREATE INDEX IF NOT EXISTS trinity_lessons_biz ON trinity_lessons (business_id, agent_key);
ALTER TABLE trinity_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS trinity_settings_owner ON trinity_settings;
CREATE POLICY trinity_settings_owner ON trinity_settings FOR ALL
  USING ((auth.uid() = business_id) OR (business_id IN (SELECT tm.user_id FROM team_members tm WHERE tm.email = (auth.jwt() ->> 'email'))))
  WITH CHECK ((auth.uid() = business_id) OR (business_id IN (SELECT tm.user_id FROM team_members tm WHERE tm.email = (auth.jwt() ->> 'email'))));
DROP POLICY IF EXISTS view_only_ins ON trinity_settings; CREATE POLICY view_only_ins ON trinity_settings AS RESTRICTIVE FOR INSERT WITH CHECK (NOT is_view_only());
DROP POLICY IF EXISTS view_only_upd ON trinity_settings; CREATE POLICY view_only_upd ON trinity_settings AS RESTRICTIVE FOR UPDATE USING (NOT is_view_only());
DROP POLICY IF EXISTS view_only_del ON trinity_settings; CREATE POLICY view_only_del ON trinity_settings AS RESTRICTIVE FOR DELETE USING (NOT is_view_only());
ALTER TABLE trinity_signals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS trinity_signals_owner ON trinity_signals;
CREATE POLICY trinity_signals_owner ON trinity_signals FOR ALL
  USING ((auth.uid() = business_id) OR (business_id IN (SELECT tm.user_id FROM team_members tm WHERE tm.email = (auth.jwt() ->> 'email'))))
  WITH CHECK ((auth.uid() = business_id) OR (business_id IN (SELECT tm.user_id FROM team_members tm WHERE tm.email = (auth.jwt() ->> 'email'))));
DROP POLICY IF EXISTS view_only_ins ON trinity_signals; CREATE POLICY view_only_ins ON trinity_signals AS RESTRICTIVE FOR INSERT WITH CHECK (NOT is_view_only());
DROP POLICY IF EXISTS view_only_upd ON trinity_signals; CREATE POLICY view_only_upd ON trinity_signals AS RESTRICTIVE FOR UPDATE USING (NOT is_view_only());
DROP POLICY IF EXISTS view_only_del ON trinity_signals; CREATE POLICY view_only_del ON trinity_signals AS RESTRICTIVE FOR DELETE USING (NOT is_view_only());
ALTER TABLE trinity_cases ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS trinity_cases_owner ON trinity_cases;
CREATE POLICY trinity_cases_owner ON trinity_cases FOR ALL
  USING ((auth.uid() = business_id) OR (business_id IN (SELECT tm.user_id FROM team_members tm WHERE tm.email = (auth.jwt() ->> 'email'))))
  WITH CHECK ((auth.uid() = business_id) OR (business_id IN (SELECT tm.user_id FROM team_members tm WHERE tm.email = (auth.jwt() ->> 'email'))));
DROP POLICY IF EXISTS view_only_ins ON trinity_cases; CREATE POLICY view_only_ins ON trinity_cases AS RESTRICTIVE FOR INSERT WITH CHECK (NOT is_view_only());
DROP POLICY IF EXISTS view_only_upd ON trinity_cases; CREATE POLICY view_only_upd ON trinity_cases AS RESTRICTIVE FOR UPDATE USING (NOT is_view_only());
DROP POLICY IF EXISTS view_only_del ON trinity_cases; CREATE POLICY view_only_del ON trinity_cases AS RESTRICTIVE FOR DELETE USING (NOT is_view_only());
ALTER TABLE trinity_lessons ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS trinity_lessons_owner ON trinity_lessons;
CREATE POLICY trinity_lessons_owner ON trinity_lessons FOR ALL
  USING ((auth.uid() = business_id) OR (business_id IN (SELECT tm.user_id FROM team_members tm WHERE tm.email = (auth.jwt() ->> 'email'))))
  WITH CHECK ((auth.uid() = business_id) OR (business_id IN (SELECT tm.user_id FROM team_members tm WHERE tm.email = (auth.jwt() ->> 'email'))));
DROP POLICY IF EXISTS view_only_ins ON trinity_lessons; CREATE POLICY view_only_ins ON trinity_lessons AS RESTRICTIVE FOR INSERT WITH CHECK (NOT is_view_only());
DROP POLICY IF EXISTS view_only_upd ON trinity_lessons; CREATE POLICY view_only_upd ON trinity_lessons AS RESTRICTIVE FOR UPDATE USING (NOT is_view_only());
DROP POLICY IF EXISTS view_only_del ON trinity_lessons; CREATE POLICY view_only_del ON trinity_lessons AS RESTRICTIVE FOR DELETE USING (NOT is_view_only());

-- Health heartbeat and closed-loop verification
ALTER TABLE trinity_settings ADD COLUMN IF NOT EXISTS last_sweep_at TIMESTAMPTZ, ADD COLUMN IF NOT EXISTS last_sweep_errors INT NOT NULL DEFAULT 0;
ALTER TABLE trinity_cases ADD COLUMN IF NOT EXISTS escalated_at TIMESTAMPTZ, ADD COLUMN IF NOT EXISTS task_title TEXT;

-- Development Project Portal: documents investors may see
ALTER TABLE dev_documents ADD COLUMN IF NOT EXISTS shared_with_investors BOOLEAN NOT NULL DEFAULT false;
