
-- Enum for status
DO $$ BEGIN
  CREATE TYPE public.security_finding_status AS ENUM
    ('open','in_progress','fixed','wont_fix','ignored','resolved_by_scan');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.security_finding_severity AS ENUM
    ('low','medium','high','critical');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Main table
CREATE TABLE public.security_findings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  finding_key text NOT NULL UNIQUE,
  scanner_name text,
  title text NOT NULL,
  description text,
  severity public.security_finding_severity NOT NULL DEFAULT 'medium',
  evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  status public.security_finding_status NOT NULL DEFAULT 'open',
  owner_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  notes text,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.security_findings TO authenticated;
GRANT ALL ON public.security_findings TO service_role;

ALTER TABLE public.security_findings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Security admins can read findings"
  ON public.security_findings FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','director']::app_role[]));

CREATE POLICY "Security admins can insert findings"
  ON public.security_findings FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','director']::app_role[]));

CREATE POLICY "Security admins can update findings"
  ON public.security_findings FOR UPDATE TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','director']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','director']::app_role[]));

CREATE POLICY "Security admins can delete findings"
  ON public.security_findings FOR DELETE TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin']::app_role[]));

CREATE INDEX idx_security_findings_status ON public.security_findings(status);
CREATE INDEX idx_security_findings_severity ON public.security_findings(severity);
CREATE INDEX idx_security_findings_owner ON public.security_findings(owner_id);

-- updated_at trigger (reuse standard function if present, else create)
CREATE OR REPLACE FUNCTION public.security_findings_touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

CREATE TRIGGER trg_security_findings_updated_at
  BEFORE UPDATE ON public.security_findings
  FOR EACH ROW EXECUTE FUNCTION public.security_findings_touch_updated_at();

-- Events / audit
CREATE TABLE public.security_finding_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  finding_id uuid NOT NULL REFERENCES public.security_findings(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  from_value text,
  to_value text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.security_finding_events TO authenticated;
GRANT ALL ON public.security_finding_events TO service_role;

ALTER TABLE public.security_finding_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Security admins can read events"
  ON public.security_finding_events FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','director']::app_role[]));

CREATE POLICY "Security admins can insert events"
  ON public.security_finding_events FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','director']::app_role[]));

CREATE INDEX idx_security_finding_events_finding ON public.security_finding_events(finding_id, created_at DESC);
