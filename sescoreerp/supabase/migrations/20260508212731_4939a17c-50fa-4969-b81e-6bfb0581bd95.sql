ALTER TABLE public.tenders
  ADD COLUMN IF NOT EXISTS scrape_job_id uuid REFERENCES public.tender_scrape_jobs(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_tenders_scrape_job ON public.tenders(scrape_job_id);