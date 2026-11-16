-- Finance + exceptions alert scanner.
-- Idempotent: uses related_table + related_id + type to dedupe per-user.
CREATE OR REPLACE FUNCTION public.scan_finance_alerts()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  recipients uuid[];
  ar_count int := 0;
  ap_count int := 0;
  hse_count int := 0;
  rec record;
  due_amt numeric;
  days_overdue int;
  sev text;
BEGIN
  -- Recipients: super_admin, admin, accounts
  SELECT array_agg(DISTINCT user_id)
    INTO recipients
    FROM public.user_roles
    WHERE role IN ('super_admin','admin','accounts');

  IF recipients IS NULL OR array_length(recipients,1) IS NULL THEN
    RETURN jsonb_build_object('ar', 0, 'ap', 0, 'hse', 0, 'note', 'no recipients');
  END IF;

  -- 1) Overdue AR (high severity = >60 days; medium = >30; ignore <=0)
  FOR rec IN
    SELECT id, invoice_no, total, paid_amount, due_date, project_id
    FROM public.gst_invoices
    WHERE due_date < CURRENT_DATE
      AND status NOT IN ('paid','cancelled')
  LOOP
    due_amt := COALESCE(rec.total,0) - COALESCE(rec.paid_amount,0);
    IF due_amt <= 0 THEN CONTINUE; END IF;
    days_overdue := (CURRENT_DATE - rec.due_date);
    -- only alert at high severity (>60d) — keeps the bell quiet
    IF days_overdue <= 60 THEN CONTINUE; END IF;

    -- skip if already alerted any user for this invoice
    IF EXISTS (
      SELECT 1 FROM public.notifications
      WHERE type = 'finance.ar_overdue_high'
        AND related_table = 'gst_invoices'
        AND related_id = rec.id::text
    ) THEN CONTINUE; END IF;

    PERFORM public.notify_users(
      recipients,
      'finance.ar_overdue_high',
      'AR overdue: ' || rec.invoice_no,
      '₹' || to_char(due_amt, 'FM999G999G999D00') || ' overdue by ' || days_overdue || ' days',
      '/finance/aging',
      'gst_invoices', rec.id::text
    );
    ar_count := ar_count + 1;
  END LOOP;

  -- 2) Overdue AP (high severity = >60 days)
  FOR rec IN
    SELECT id, invoice_no, total_amount, due_date
    FROM public.vendor_invoices
    WHERE due_date < CURRENT_DATE
      AND status <> 'paid'
  LOOP
    days_overdue := (CURRENT_DATE - rec.due_date);
    IF days_overdue <= 60 THEN CONTINUE; END IF;

    IF EXISTS (
      SELECT 1 FROM public.notifications
      WHERE type = 'finance.ap_overdue_high'
        AND related_table = 'vendor_invoices'
        AND related_id = rec.id::text
    ) THEN CONTINUE; END IF;

    PERFORM public.notify_users(
      recipients,
      'finance.ap_overdue_high',
      'AP overdue: ' || rec.invoice_no,
      '₹' || to_char(COALESCE(rec.total_amount,0), 'FM999G999G999D00') || ' payable, overdue by ' || days_overdue || ' days',
      '/finance/bills',
      'vendor_invoices', rec.id::text
    );
    ap_count := ap_count + 1;
  END LOOP;

  -- 3) Newly opened high/critical HSE incidents in the last 24h
  --    (existing trigger fires on insert; this catches any inserted while users were offline / via direct DB writes,
  --     and keeps an idempotent daily sweep — dedupes via related_id.)
  FOR rec IN
    SELECT id, severity, description
    FROM public.hse_incidents
    WHERE severity IN ('high','critical')
      AND status <> 'closed'
      AND created_at >= now() - interval '24 hours'
  LOOP
    IF EXISTS (
      SELECT 1 FROM public.notifications
      WHERE type = 'exception.hse_high'
        AND related_table = 'hse_incidents'
        AND related_id = rec.id::text
    ) THEN CONTINUE; END IF;

    sev := rec.severity::text;
    PERFORM public.notify_users(
      recipients,
      'exception.hse_high',
      'High-severity HSE incident',
      upper(sev) || ': ' || LEFT(COALESCE(rec.description,''), 200),
      '/hse/incidents',
      'hse_incidents', rec.id::text
    );
    hse_count := hse_count + 1;
  END LOOP;

  RETURN jsonb_build_object('ar', ar_count, 'ap', ap_count, 'hse', hse_count);
END;
$$;

-- Allow admins/accounts/PMs to invoke manually
REVOKE ALL ON FUNCTION public.scan_finance_alerts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.scan_finance_alerts() TO authenticated;

-- Wrapper that enforces role check (the SECURITY DEFINER body runs as owner)
CREATE OR REPLACE FUNCTION public.run_finance_alerts_scan()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_any_role(auth.uid(),
       ARRAY['super_admin','admin','accounts','project_manager']::public.app_role[]) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;
  RETURN public.scan_finance_alerts();
END;
$$;
REVOKE ALL ON FUNCTION public.run_finance_alerts_scan() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.run_finance_alerts_scan() TO authenticated;

-- Schedule a daily sweep at 03:00 UTC (08:30 IST runs at 03:00 UTC ≈)
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA extensions;
DO $$
BEGIN
  PERFORM cron.unschedule('scan-finance-alerts-daily')
    WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'scan-finance-alerts-daily');
  PERFORM cron.schedule(
    'scan-finance-alerts-daily',
    '0 3 * * *',
    $cmd$ SELECT public.scan_finance_alerts(); $cmd$
  );
END $$;
