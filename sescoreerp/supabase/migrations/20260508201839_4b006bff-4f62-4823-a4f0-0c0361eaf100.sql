
-- Extend tenders table
ALTER TABLE public.tenders
  ADD COLUMN IF NOT EXISTS tender_no_external text,
  ADD COLUMN IF NOT EXISTS portal text,
  ADD COLUMN IF NOT EXISTS portal_url text,
  ADD COLUMN IF NOT EXISTS category text,
  ADD COLUMN IF NOT EXISTS location text,
  ADD COLUMN IF NOT EXISTS bid_security numeric,
  ADD COLUMN IF NOT EXISTS tender_fee numeric,
  ADD COLUMN IF NOT EXISTS eligibility_json jsonb,
  ADD COLUMN IF NOT EXISTS documents_required_json jsonb,
  ADD COLUMN IF NOT EXISTS pre_qualification_json jsonb,
  ADD COLUMN IF NOT EXISTS competitor_log jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS ai_eligibility_score integer,
  ADD COLUMN IF NOT EXISTS ai_win_probability integer,
  ADD COLUMN IF NOT EXISTS ai_summary text,
  ADD COLUMN IF NOT EXISTS ai_red_flags jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS ai_scope text,
  ADD COLUMN IF NOT EXISTS last_ai_analyzed_at timestamptz,
  ADD COLUMN IF NOT EXISTS scraped_at timestamptz,
  ADD COLUMN IF NOT EXISTS source_portal_id uuid;

CREATE INDEX IF NOT EXISTS idx_tenders_portal ON public.tenders(portal);
CREATE INDEX IF NOT EXISTS idx_tenders_status ON public.tenders(status);
CREATE INDEX IF NOT EXISTS idx_tenders_deadline ON public.tenders(submission_deadline);
CREATE UNIQUE INDEX IF NOT EXISTS uq_tenders_external_portal ON public.tenders(tender_no_external, portal) WHERE tender_no_external IS NOT NULL;

-- Tender portals (the user's 9 sources)
CREATE TABLE IF NOT EXISTS public.tender_portals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text UNIQUE NOT NULL,
  base_url text NOT NULL,
  search_url text,
  login_required boolean NOT NULL DEFAULT false,
  username text,
  notes text,
  keywords text[] DEFAULT ARRAY[]::text[],
  categories text[] DEFAULT ARRAY[]::text[],
  is_active boolean NOT NULL DEFAULT true,
  scrape_engine text NOT NULL DEFAULT 'firecrawl',
  last_scraped_at timestamptz,
  last_scrape_status text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.tender_portals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "portals_read_all" ON public.tender_portals FOR SELECT TO authenticated USING (true);
CREATE POLICY "portals_priv_write" ON public.tender_portals FOR ALL TO authenticated
  USING (is_admin(auth.uid()) OR has_role(auth.uid(), 'tender_manager'))
  WITH CHECK (is_admin(auth.uid()) OR has_role(auth.uid(), 'tender_manager'));

CREATE TRIGGER trg_portals_updated BEFORE UPDATE ON public.tender_portals
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Scrape job history
CREATE TABLE IF NOT EXISTS public.tender_scrape_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  portal_id uuid REFERENCES public.tender_portals(id) ON DELETE CASCADE,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  status text NOT NULL DEFAULT 'running',
  found_count integer DEFAULT 0,
  new_count integer DEFAULT 0,
  error_message text,
  triggered_by uuid,
  log jsonb
);
ALTER TABLE public.tender_scrape_jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "jobs_read_all" ON public.tender_scrape_jobs FOR SELECT TO authenticated USING (true);
CREATE POLICY "jobs_priv_write" ON public.tender_scrape_jobs FOR ALL TO authenticated
  USING (is_admin(auth.uid()) OR has_role(auth.uid(), 'tender_manager'))
  WITH CHECK (is_admin(auth.uid()) OR has_role(auth.uid(), 'tender_manager'));
CREATE INDEX IF NOT EXISTS idx_jobs_portal ON public.tender_scrape_jobs(portal_id, started_at DESC);

-- Tender documents
CREATE TABLE IF NOT EXISTS public.tender_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tender_id uuid NOT NULL REFERENCES public.tenders(id) ON DELETE CASCADE,
  title text NOT NULL,
  doc_type text,
  file_url text,
  file_path text,
  size_bytes bigint,
  uploaded_by uuid,
  ai_extracted_text text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.tender_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tdocs_read_all" ON public.tender_documents FOR SELECT TO authenticated USING (true);
CREATE POLICY "tdocs_priv_write" ON public.tender_documents FOR ALL TO authenticated
  USING (is_admin(auth.uid()) OR has_role(auth.uid(), 'tender_manager'))
  WITH CHECK (is_admin(auth.uid()) OR has_role(auth.uid(), 'tender_manager'));
CREATE INDEX IF NOT EXISTS idx_tdocs_tender ON public.tender_documents(tender_id);

-- Tender milestones
CREATE TABLE IF NOT EXISTS public.tender_milestones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tender_id uuid NOT NULL REFERENCES public.tenders(id) ON DELETE CASCADE,
  milestone_type text NOT NULL,
  due_date timestamptz NOT NULL,
  completed_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.tender_milestones ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tmil_read_all" ON public.tender_milestones FOR SELECT TO authenticated USING (true);
CREATE POLICY "tmil_priv_write" ON public.tender_milestones FOR ALL TO authenticated
  USING (is_admin(auth.uid()) OR has_role(auth.uid(), 'tender_manager'))
  WITH CHECK (is_admin(auth.uid()) OR has_role(auth.uid(), 'tender_manager'));
CREATE INDEX IF NOT EXISTS idx_tmil_tender ON public.tender_milestones(tender_id, due_date);

-- Competitor intel
CREATE TABLE IF NOT EXISTS public.competitor_intel (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  competitor_name text NOT NULL,
  category text,
  portal text,
  win_history jsonb DEFAULT '[]'::jsonb,
  notes text,
  rating numeric,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.competitor_intel ENABLE ROW LEVEL SECURITY;
CREATE POLICY "compi_read_all" ON public.competitor_intel FOR SELECT TO authenticated USING (true);
CREATE POLICY "compi_priv_write" ON public.competitor_intel FOR ALL TO authenticated
  USING (is_admin(auth.uid()) OR has_role(auth.uid(), 'tender_manager'))
  WITH CHECK (is_admin(auth.uid()) OR has_role(auth.uid(), 'tender_manager'));
CREATE TRIGGER trg_compi_updated BEFORE UPDATE ON public.competitor_intel
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Seed the 9 default Indian tender portals (idempotent)
INSERT INTO public.tender_portals (name, slug, base_url, search_url, login_required, scrape_engine, keywords, notes) VALUES
  ('GeM', 'gem', 'https://gem.gov.in', 'https://gem.gov.in/all_categories', true, 'firecrawl', ARRAY['electrical','ELV','fire','BMS','CCTV','UPS'], 'Login + DSC required for bidding. Bot reads listings only.'),
  ('CPPP (eProcure)', 'cppp', 'https://eprocure.gov.in/cppp', 'https://eprocure.gov.in/cppp/latestactivetendersnew', false, 'firecrawl', ARRAY['electrical','ELV','fire','BMS','HVAC'], 'Public listings, easiest to scrape.'),
  ('IREPS (Railways)', 'ireps', 'https://www.ireps.gov.in', 'https://www.ireps.gov.in/epsn/anonymHome.do', false, 'firecrawl', ARRAY['signalling','electrical','telecom'], 'Indian Railways e-procurement.'),
  ('Maharashtra Tenders', 'maha', 'https://mahatenders.gov.in', 'https://mahatenders.gov.in/nicgep/app', false, 'firecrawl', ARRAY['electrical','ELV','fire'], 'Maharashtra state portal.'),
  ('UP Tenders', 'up', 'https://etender.up.nic.in', 'https://etender.up.nic.in/nicgep/app', false, 'firecrawl', ARRAY['electrical','ELV'], 'UP state portal.'),
  ('Karnataka Tenders', 'ka', 'https://eproc.karnataka.gov.in', 'https://eproc.karnataka.gov.in/eproc/', false, 'firecrawl', ARRAY['electrical','ELV','fire'], 'Karnataka eProc.'),
  ('Defence (DRDO/MES)', 'defence', 'https://www.defproc.gov.in', 'https://www.defproc.gov.in/nicgep/app', false, 'firecrawl', ARRAY['electrical','ELV','fire','security'], 'Defence procurement portal.'),
  ('TenderTiger', 'tendertiger', 'https://www.tendertiger.com', 'https://www.tendertiger.com/Tender/Free-Tender.aspx', false, 'firecrawl', ARRAY['electrical EPC','ELV','fire fighting'], 'Private aggregator.'),
  ('BidAssist', 'bidassist', 'https://bidassist.com', 'https://bidassist.com/all-tenders', false, 'firecrawl', ARRAY['electrical','ELV','fire','BMS'], 'Private aggregator with rich filters.')
ON CONFLICT (slug) DO NOTHING;
