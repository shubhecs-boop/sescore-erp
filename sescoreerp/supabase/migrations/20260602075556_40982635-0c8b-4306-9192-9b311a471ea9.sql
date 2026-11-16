
-- Add state + priority for state-wise prioritized tender scraping
ALTER TABLE public.tenders
  ADD COLUMN IF NOT EXISTS state text;

CREATE INDEX IF NOT EXISTS idx_tenders_state ON public.tenders(state);
CREATE INDEX IF NOT EXISTS idx_tenders_scraped_at ON public.tenders(scraped_at DESC);
CREATE INDEX IF NOT EXISTS idx_tenders_publish_date ON public.tenders(publish_date DESC);

ALTER TABLE public.tender_portals
  ADD COLUMN IF NOT EXISTS state text,
  ADD COLUMN IF NOT EXISTS state_priority integer NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS max_age_days integer NOT NULL DEFAULT 30;

-- Comment: state_priority: 1=Gujarat (home), 2=neighbouring (MH/RJ/MP/DD/DN),
-- 3=other states, 4=central/all-India. Scraper processes lower numbers first.

-- Seed sensible defaults for existing rows: bump anything that looks Gujarat-ish
UPDATE public.tender_portals
   SET state_priority = 1, state = COALESCE(state,'Gujarat')
 WHERE state_priority = 3
   AND (
        lower(name)  ~ '(gujarat|gj|nprocure|gepnic|gem-gj)'
     OR lower(slug)  ~ '(gujarat|gj|nprocure)'
     OR lower(base_url) ~ '(gujarat|nprocure|gepnic.cgg.gov)'
   );

UPDATE public.tender_portals
   SET state_priority = 2
 WHERE state_priority = 3
   AND lower(name||' '||slug||' '||base_url) ~ '(maharashtra|mahatender|rajasthan|sppp|madhya|mpeproc|daman|dadra|nagar)';

UPDATE public.tender_portals
   SET state_priority = 4
 WHERE state_priority = 3
   AND lower(name||' '||slug||' '||base_url) ~ '(gem\.gov|eprocure\.gov|cppp|central|railways|defence)';
