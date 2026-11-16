-- Add geo-tagged photo metadata (path, lat, lng, accuracy, captured_at)
ALTER TABLE public.daily_site_reports
  ADD COLUMN IF NOT EXISTS photos jsonb NOT NULL DEFAULT '[]'::jsonb;