-- Repairs flow: a tenant reports a repair on WhatsApp with a photo, the AI asks follow-up questions and gives a job
-- number, creates a ticket (gas/fire/flooding/electrical danger alerts a person at once), contractors quote for it,
-- staff pick one, the landlord approves it, then the contractor is instructed, the work is completed and the
-- invoice is paid. The AI never approves or pays anything: every money or go-ahead step below is a plain
-- staff/landlord action through an authenticated route, never an AI approval type.

-- ---------- job numbers ----------
CREATE SEQUENCE IF NOT EXISTS repair_job_seq START 1000;

CREATE OR REPLACE FUNCTION next_job_no() RETURNS TEXT
LANGUAGE sql AS $$
  SELECT 'RPR-' || to_char(now(), 'YY') || lpad(nextval('repair_job_seq')::text, 5, '0')
$$;

-- ---------- existing maintenance tables: the new fields a repair ticket needs ----------
ALTER TABLE pm_maintenance ADD COLUMN IF NOT EXISTS job_no TEXT;
ALTER TABLE pm_maintenance ADD COLUMN IF NOT EXISTS category TEXT;
ALTER TABLE pm_maintenance ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'staff';
ALTER TABLE pm_maintenance ADD COLUMN IF NOT EXISTS danger BOOLEAN DEFAULT false;
ALTER TABLE pm_maintenance ADD COLUMN IF NOT EXISTS danger_alerted_at TIMESTAMPTZ;
ALTER TABLE pm_maintenance ADD COLUMN IF NOT EXISTS selected_quote_id UUID;
ALTER TABLE pm_maintenance ADD COLUMN IF NOT EXISTS quote_approved_at TIMESTAMPTZ;
ALTER TABLE pm_maintenance ADD COLUMN IF NOT EXISTS quote_approved_by TEXT;
ALTER TABLE pm_maintenance ADD COLUMN IF NOT EXISTS instructed_at TIMESTAMPTZ;
CREATE UNIQUE INDEX IF NOT EXISTS pm_maintenance_job_no_idx ON pm_maintenance(job_no) WHERE job_no IS NOT NULL;

ALTER TABLE estate_maintenance ADD COLUMN IF NOT EXISTS job_no TEXT;
ALTER TABLE estate_maintenance ADD COLUMN IF NOT EXISTS category TEXT;
ALTER TABLE estate_maintenance ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'staff';
ALTER TABLE estate_maintenance ADD COLUMN IF NOT EXISTS danger BOOLEAN DEFAULT false;
ALTER TABLE estate_maintenance ADD COLUMN IF NOT EXISTS danger_alerted_at TIMESTAMPTZ;
ALTER TABLE estate_maintenance ADD COLUMN IF NOT EXISTS selected_quote_id UUID;
ALTER TABLE estate_maintenance ADD COLUMN IF NOT EXISTS quote_approved_at TIMESTAMPTZ;
ALTER TABLE estate_maintenance ADD COLUMN IF NOT EXISTS quote_approved_by TEXT;
ALTER TABLE estate_maintenance ADD COLUMN IF NOT EXISTS instructed_at TIMESTAMPTZ;
CREATE UNIQUE INDEX IF NOT EXISTS estate_maintenance_job_no_idx ON estate_maintenance(job_no) WHERE job_no IS NOT NULL;

-- ---------- invoices: paid or not ----------
ALTER TABLE maintenance_invoices ADD COLUMN IF NOT EXISTS paid BOOLEAN DEFAULT false;
ALTER TABLE maintenance_invoices ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;

-- ---------- WhatsApp: keep the photo a tenant sends ----------
ALTER TABLE whatsapp_messages ADD COLUMN IF NOT EXISTS media_url TEXT;
ALTER TABLE whatsapp_messages ADD COLUMN IF NOT EXISTS media_type TEXT;

-- ---------- contractor quotes ----------
-- One row per contractor invited to quote for a repair ticket. Staff create these (never the AI) and pick the
-- winner; the landlord then approves it on the ticket itself (pm_maintenance/estate_maintenance.quote_approved_at).
-- A contractor never gets a login: they reach their own quote only through the random `token` on a public page
-- (app/contractor-quote/[token]), via a server route using the service role. There is no anon/public RLS policy
-- on this table, so it is never exposed directly.
CREATE TABLE IF NOT EXISTS repair_quotes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL,
  source TEXT NOT NULL,
  maintenance_id UUID NOT NULL,
  contractor_id UUID REFERENCES vendor_contractors(id) ON DELETE SET NULL,
  token TEXT,
  status TEXT NOT NULL DEFAULT 'requested',
  amount NUMERIC,
  currency TEXT DEFAULT 'GBP',
  note TEXT,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  submitted_at TIMESTAMPTZ,
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE repair_quotes ADD COLUMN IF NOT EXISTS business_id UUID;
ALTER TABLE repair_quotes ADD COLUMN IF NOT EXISTS source TEXT;
ALTER TABLE repair_quotes ADD COLUMN IF NOT EXISTS maintenance_id UUID;
ALTER TABLE repair_quotes ADD COLUMN IF NOT EXISTS contractor_id UUID;
ALTER TABLE repair_quotes ADD COLUMN IF NOT EXISTS token TEXT;
ALTER TABLE repair_quotes ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'requested';
ALTER TABLE repair_quotes ADD COLUMN IF NOT EXISTS amount NUMERIC;
ALTER TABLE repair_quotes ADD COLUMN IF NOT EXISTS currency TEXT DEFAULT 'GBP';
ALTER TABLE repair_quotes ADD COLUMN IF NOT EXISTS note TEXT;
ALTER TABLE repair_quotes ADD COLUMN IF NOT EXISTS requested_at TIMESTAMPTZ DEFAULT now();
ALTER TABLE repair_quotes ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ;
ALTER TABLE repair_quotes ADD COLUMN IF NOT EXISTS decided_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS repair_quotes_job_idx ON repair_quotes(source, maintenance_id);
CREATE UNIQUE INDEX IF NOT EXISTS repair_quotes_token_idx ON repair_quotes(token) WHERE token IS NOT NULL;

ALTER TABLE repair_quotes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS repair_quotes_team_rw ON repair_quotes;
CREATE POLICY repair_quotes_team_rw ON repair_quotes FOR ALL USING (
  business_id = auth.uid() OR business_id IN (SELECT tm.user_id FROM team_members tm WHERE tm.email = (auth.jwt() ->> 'email'))
) WITH CHECK (
  business_id = auth.uid() OR business_id IN (SELECT tm.user_id FROM team_members tm WHERE tm.email = (auth.jwt() ->> 'email'))
);

NOTIFY pgrst, 'reload schema';
