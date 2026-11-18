-- Background jobs for the app's /api/public/hooks/* endpoints.
--
-- Every hook requires "Authorization: Bearer <CRON_SECRET>" (src/lib/cron-auth.ts), but no job
-- ever sent it: reports-run sent an anon "apikey" header to the old Lovable URL, the tender
-- scraper sent nothing, and the other hooks were never scheduled in the database. So the
-- notification e-mail queue, scheduled reports, workflow escalation, payroll SLA checks,
-- overdue-invoice scans and document-retention alerts never ran.
--
-- The app URL and secret live in Supabase Vault (not in git, not in cron.job):
--   select vault.create_secret('https://erp.sesprojects.in', 'app_base_url');
--   select vault.create_secret('<same value as CRON_SECRET on Vercel>', 'cron_secret');
-- Without them the jobs do nothing and log a notice.

CREATE OR REPLACE FUNCTION public.call_app_hook(_path text, _body jsonb DEFAULT '{}'::jsonb)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  _base text;
  _secret text;
BEGIN
  SELECT decrypted_secret INTO _base FROM vault.decrypted_secrets WHERE name = 'app_base_url';
  SELECT decrypted_secret INTO _secret FROM vault.decrypted_secrets WHERE name = 'cron_secret';
  IF _base IS NULL OR _secret IS NULL THEN
    RAISE NOTICE 'call_app_hook(%): vault secrets app_base_url / cron_secret are not set; skipping', _path;
    RETURN NULL;
  END IF;
  RETURN net.http_post(
    url := rtrim(_base, '/') || _path,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || _secret),
    body := _body,
    timeout_milliseconds := 30000
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.call_app_hook(text, jsonb) FROM PUBLIC, anon, authenticated;

-- (Re)create the schedules. cron.schedule with an existing name replaces that job.
SELECT cron.unschedule(jobname) FROM cron.job WHERE jobname = 'reports-run-every-5min';
SELECT cron.schedule('app-notification-drain',      '* * * * *',    $$select public.call_app_hook('/api/public/hooks/notification-drain')$$);
SELECT cron.schedule('app-reports-run',             '*/5 * * * *',  $$select public.call_app_hook('/api/public/hooks/reports-run')$$);
SELECT cron.schedule('app-workflow-escalate',       '*/10 * * * *', $$select public.call_app_hook('/api/public/hooks/workflow-escalate')$$);
SELECT cron.schedule('app-analytics-refresh',       '15 * * * *',   $$select public.call_app_hook('/api/public/hooks/analytics-refresh')$$);
SELECT cron.schedule('app-payroll-sla-check',       '20 * * * *',   $$select public.call_app_hook('/api/public/hooks/payroll-sla-check')$$);
SELECT cron.schedule('app-scan-overdue-invoices',   '30 3 * * *',   $$select public.call_app_hook('/api/public/hooks/scan-overdue-invoices')$$);
SELECT cron.schedule('app-document-retention',      '45 3 * * *',   $$select public.call_app_hook('/api/public/hooks/document-retention-alerts')$$);

-- Tender scraping stays opt-in from the Tenders screen; it now calls the current app with the secret.
CREATE OR REPLACE FUNCTION public.set_tender_scrape_cron(_schedule text, _enabled boolean)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, cron, extensions
AS $$
DECLARE
  job_name text := 'scrape-tenders-daily';
  result_id bigint;
BEGIN
  IF NOT (public.is_admin(auth.uid()) OR public.has_role(auth.uid(), 'tender_manager'::public.app_role)) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  PERFORM cron.unschedule(job_name) WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = job_name);

  IF _enabled THEN
    SELECT cron.schedule(job_name, _schedule, $cmd$select public.call_app_hook('/api/public/hooks/scrape-tenders')$cmd$)
      INTO result_id;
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
