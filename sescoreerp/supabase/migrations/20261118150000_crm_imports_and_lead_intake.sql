-- CRM: bulk imports, detailed quote lines, and inbound lead webhooks
-- (website landing pages, IndiaMART, JustDial, Facebook / Instagram lead ads,
-- LinkedIn and others through Zapier / Make).

-- 1. Quote lines carry a detailed specification and a unit of measure.
ALTER TABLE public.quotation_lines
  ADD COLUMN IF NOT EXISTS specification text,
  ADD COLUMN IF NOT EXISTS unit text;

-- 2. Leads remember where an automatically received lead came from, so a portal
--    that retries a webhook does not create the same lead twice.
ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS external_source text,
  ADD COLUMN IF NOT EXISTS external_id text,
  ADD COLUMN IF NOT EXISTS intake_payload jsonb;

-- NULL external_id values never collide, so manual leads are unaffected.
CREATE UNIQUE INDEX IF NOT EXISTS leads_external_ref_key
  ON public.leads (company_id, external_source, external_id);

-- 3. One row per connected lead source. The token is the secret part of the
--    webhook URL: /api/public/hooks/lead-intake/<token>
CREATE TABLE IF NOT EXISTS public.lead_intake_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  source text NOT NULL CHECK (source IN ('website', 'indiamart', 'justdial', 'meta', 'linkedin', 'zapier', 'other')),
  label text NOT NULL,
  token text NOT NULL UNIQUE DEFAULT (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  lead_type text NOT NULL DEFAULT 'client'
    CHECK (lead_type IN ('client', 'architect', 'mep', 'security_elv', 'pmc', 'contractor', 'govt', 'oem', 'other')),
  owner uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  is_active boolean NOT NULL DEFAULT true,
  lead_count integer NOT NULL DEFAULT 0,
  last_received_at timestamptz,
  last_error text,
  created_by uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS lead_intake_sources_company_idx ON public.lead_intake_sources (company_id);

DROP TRIGGER IF EXISTS set_company_id_lead_intake_sources ON public.lead_intake_sources;
CREATE TRIGGER set_company_id_lead_intake_sources
  BEFORE INSERT ON public.lead_intake_sources
  FOR EACH ROW EXECUTE FUNCTION public.set_company_id_default();

GRANT SELECT, INSERT, UPDATE, DELETE ON public.lead_intake_sources TO authenticated;
GRANT ALL ON public.lead_intake_sources TO service_role;
ALTER TABLE public.lead_intake_sources ENABLE ROW LEVEL SECURITY;

-- Same people who can write leads (admins, tender managers), limited to their company.
DROP POLICY IF EXISTS lead_intake_sources_rw ON public.lead_intake_sources;
CREATE POLICY lead_intake_sources_rw ON public.lead_intake_sources
  FOR ALL TO authenticated
  USING (
    (public.is_admin(auth.uid()) OR public.has_role(auth.uid(), 'tender_manager'))
    AND (public.is_super_admin(auth.uid()) OR company_id = public.current_company_id())
  )
  WITH CHECK (
    (public.is_admin(auth.uid()) OR public.has_role(auth.uid(), 'tender_manager'))
    AND (public.is_super_admin(auth.uid()) OR company_id = public.current_company_id())
  );

-- Counter bump used by the webhook (service role), kept atomic.
CREATE OR REPLACE FUNCTION public.lead_intake_mark_received(_source_id uuid, _created boolean, _error text DEFAULT NULL)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  UPDATE public.lead_intake_sources
     SET lead_count = lead_count + CASE WHEN _created THEN 1 ELSE 0 END,
         last_received_at = now(),
         last_error = _error
   WHERE id = _source_id;
$$;
REVOKE EXECUTE ON FUNCTION public.lead_intake_mark_received(uuid, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lead_intake_mark_received(uuid, boolean, text) TO service_role;
