-- 1. login_url column on portals
ALTER TABLE public.tender_portals
  ADD COLUMN IF NOT EXISTS login_url text;

-- 2. settings table (single-row, keyed by id='global')
CREATE TABLE IF NOT EXISTS public.tender_scrape_settings (
  id text PRIMARY KEY DEFAULT 'global',
  cron_schedule text NOT NULL DEFAULT '0 3 * * *',
  enabled boolean NOT NULL DEFAULT true,
  updated_by uuid REFERENCES auth.users(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.tender_scrape_settings (id, cron_schedule, enabled)
VALUES ('global', '0 3 * * *', true)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.tender_scrape_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "settings_read_all" ON public.tender_scrape_settings
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "settings_priv_write" ON public.tender_scrape_settings
  FOR ALL TO authenticated
  USING (is_admin(auth.uid()) OR has_role(auth.uid(), 'tender_manager'::app_role))
  WITH CHECK (is_admin(auth.uid()) OR has_role(auth.uid(), 'tender_manager'::app_role));

-- 3. SECURITY DEFINER helper to update pg_cron from the app
CREATE OR REPLACE FUNCTION public.set_tender_scrape_cron(_schedule text, _enabled boolean)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, cron, extensions
AS $$
DECLARE
  job_name text := 'scrape-tenders-daily';
  url text := 'https://project--0d68d65b-2769-4d5a-be73-c89bf5b55417.lovable.app/api/public/hooks/scrape-tenders';
  result_id bigint;
BEGIN
  IF NOT (public.is_admin(auth.uid()) OR public.has_role(auth.uid(), 'tender_manager'::public.app_role)) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  -- Always remove existing job (ignore if missing)
  PERFORM cron.unschedule(job_name) WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = job_name);

  IF _enabled THEN
    SELECT cron.schedule(
      job_name,
      _schedule,
      format(
        $cmd$select net.http_post(url:='%s', headers:='{"Content-Type":"application/json"}'::jsonb, body:='{}'::jsonb) as request_id;$cmd$,
        url
      )
    ) INTO result_id;
  END IF;

  UPDATE public.tender_scrape_settings
  SET cron_schedule = _schedule,
      enabled = _enabled,
      updated_by = auth.uid(),
      updated_at = now()
  WHERE id = 'global';

  RETURN COALESCE(result_id::text, 'disabled');
END;
$$;

REVOKE EXECUTE ON FUNCTION public.set_tender_scrape_cron(text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_tender_scrape_cron(text, boolean) TO authenticated;