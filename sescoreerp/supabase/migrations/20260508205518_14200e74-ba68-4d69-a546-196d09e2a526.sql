ALTER TABLE public.tender_portals
  ADD COLUMN IF NOT EXISTS cron_minutes integer NOT NULL DEFAULT 1440,
  ADD COLUMN IF NOT EXISTS next_scrape_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_tender_portals_due
  ON public.tender_portals (next_scrape_at)
  WHERE is_active = true;

CREATE UNIQUE INDEX IF NOT EXISTS uq_tenders_portal_title
  ON public.tenders (portal, lower(title))
  WHERE tender_no_external IS NULL AND portal IS NOT NULL;

CREATE OR REPLACE FUNCTION public.due_tender_portals()
RETURNS SETOF public.tender_portals
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT * FROM public.tender_portals
  WHERE is_active = true
    AND (next_scrape_at IS NULL OR next_scrape_at <= now())
  ORDER BY next_scrape_at NULLS FIRST
$$;