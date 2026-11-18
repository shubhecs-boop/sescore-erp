-- Database function bugs found by plpgsql_check (supabase db lint):
--
-- 1. Tender portal credentials: set_portal_credential / get_portal_credential call
--    pgp_sym_encrypt / pgp_sym_decrypt, but pgcrypto lives in the "extensions" schema and
--    the functions' search_path was only "public", so saving or reading a portal login failed.
ALTER FUNCTION public.set_portal_credential(uuid, text, text, text) SET search_path = public, extensions;
ALTER FUNCTION public.get_portal_credential(uuid) SET search_path = public, extensions;

-- 2. detect_analytics_anomalies used printf-style %.1f / %.2f in format(), which Postgres
--    rejects ("unrecognized format() type specifier"), so the anomaly scan errored whenever it
--    found a GRN variance, fuel or attendance anomaly. Same function, values rounded and shown with %s.
CREATE OR REPLACE FUNCTION public.detect_analytics_anomalies()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  inserted_count integer := 0;
  rec record;
  admin_ids uuid[];
BEGIN
  -- recipients = all admins + super_admins
  SELECT array_agg(user_id) INTO admin_ids
  FROM public.user_roles
  WHERE role IN ('super_admin','admin');

  -- 1) AR aging: any single invoice >90 days overdue
  FOR rec IN
    SELECT a.invoice_id, a.invoice_no, a.outstanding, a.days_overdue, a.project_id
    FROM public.mv_ar_aging a
    WHERE a.bucket = '90_plus'
      AND NOT EXISTS (
        SELECT 1 FROM public.analytics_alerts x
        WHERE x.kind = 'ar_aging' AND x.entity_id = a.invoice_id AND x.status = 'open'
      )
  LOOP
    INSERT INTO public.analytics_alerts(kind, severity, entity_type, entity_id, project_id, metric, value, message)
    VALUES ('ar_aging','high','gst_invoice',rec.invoice_id,rec.project_id,'days_overdue',rec.days_overdue,
      format('Invoice %s overdue %s days, outstanding %s', rec.invoice_no, rec.days_overdue, rec.outstanding));
    inserted_count := inserted_count + 1;
  END LOOP;

  -- 2) AP aging: vendor invoices >90 days overdue
  FOR rec IN
    SELECT a.invoice_id, a.invoice_no, a.outstanding, a.days_overdue
    FROM public.mv_ap_aging a
    WHERE a.bucket = '90_plus'
      AND NOT EXISTS (
        SELECT 1 FROM public.analytics_alerts x
        WHERE x.kind = 'ap_aging' AND x.entity_id = a.invoice_id AND x.status = 'open'
      )
  LOOP
    INSERT INTO public.analytics_alerts(kind, severity, entity_type, entity_id, metric, value, message)
    VALUES ('ap_aging','medium','vendor_invoice',rec.invoice_id,'days_overdue',rec.days_overdue,
      format('Vendor invoice %s overdue %s days, due %s', rec.invoice_no, rec.days_overdue, rec.outstanding));
    inserted_count := inserted_count + 1;
  END LOOP;

  -- 3) PO vs GRN variance > 10%
  FOR rec IN
    SELECT v.po_id, v.po_no, v.variance_pct, v.variance_amount, v.project_id
    FROM public.mv_po_grn_variance v
    WHERE ABS(v.variance_pct) > 10
      AND NOT EXISTS (
        SELECT 1 FROM public.analytics_alerts x
        WHERE x.kind = 'po_grn_variance' AND x.entity_id = v.po_id AND x.status = 'open'
      )
  LOOP
    INSERT INTO public.analytics_alerts(kind, severity, entity_type, entity_id, project_id, metric, value, message)
    VALUES ('po_grn_variance','medium','purchase_order',rec.po_id,rec.project_id,'variance_pct',rec.variance_pct,
      format('PO %s GRN variance %s%% (%s)', rec.po_no, round(rec.variance_pct::numeric, 1), round(rec.variance_amount::numeric, 2)));
    inserted_count := inserted_count + 1;
  END LOOP;

  -- 4) Fuel deviation: today's litres > mean+2.5*stddev over last 30 days for same equipment
  FOR rec IN
    WITH stats AS (
      SELECT equipment_id, AVG(litres) AS mean, STDDEV_POP(litres) AS sd
      FROM public.mv_fuel_daily
      WHERE day >= CURRENT_DATE - INTERVAL '30 days' AND day < CURRENT_DATE
      GROUP BY equipment_id
      HAVING COUNT(*) >= 5
    ),
    today AS (
      SELECT equipment_id, litres FROM public.mv_fuel_daily WHERE day = CURRENT_DATE
    )
    SELECT t.equipment_id, t.litres, s.mean, s.sd,
           CASE WHEN s.sd > 0 THEN (t.litres - s.mean)/s.sd ELSE 0 END AS z
    FROM today t JOIN stats s USING (equipment_id)
    WHERE s.sd > 0 AND ((t.litres - s.mean)/s.sd) > 2.5
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM public.analytics_alerts x
      WHERE x.kind = 'fuel_deviation' AND x.entity_id = rec.equipment_id
        AND x.created_at::date = CURRENT_DATE
    ) THEN
      INSERT INTO public.analytics_alerts(kind, severity, entity_type, entity_id, metric, value, baseline_mean, baseline_stddev, z_score, message)
      VALUES ('fuel_deviation','medium','equipment',rec.equipment_id,'litres',rec.litres,rec.mean,rec.sd,rec.z,
        format('Fuel %sL today vs mean %sL (z=%s)', round(rec.litres::numeric, 1), round(rec.mean::numeric, 1), round(rec.z::numeric, 2)));
      inserted_count := inserted_count + 1;
    END IF;
  END LOOP;

  -- 5) Attendance variance: today present < mean-2.5*sd over last 30 days
  FOR rec IN
    WITH stats AS (
      SELECT AVG(present_count) AS mean, STDDEV_POP(present_count) AS sd
      FROM public.mv_attendance_daily
      WHERE day >= CURRENT_DATE - INTERVAL '30 days' AND day < CURRENT_DATE
    ),
    today AS (
      SELECT present_count FROM public.mv_attendance_daily WHERE day = CURRENT_DATE
    )
    SELECT t.present_count, s.mean, s.sd,
           CASE WHEN s.sd > 0 THEN (t.present_count - s.mean)/s.sd ELSE 0 END AS z
    FROM today t, stats s
    WHERE s.sd > 0 AND ((t.present_count - s.mean)/s.sd) < -2.5
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM public.analytics_alerts x
      WHERE x.kind = 'attendance_drop' AND x.created_at::date = CURRENT_DATE
    ) THEN
      INSERT INTO public.analytics_alerts(kind, severity, metric, value, baseline_mean, baseline_stddev, z_score, message)
      VALUES ('attendance_drop','high','present_count',rec.present_count,rec.mean,rec.sd,rec.z,
        format('Attendance %s vs mean %s (z=%s)', rec.present_count, round(rec.mean::numeric, 1), round(rec.z::numeric, 2)));
      inserted_count := inserted_count + 1;
    END IF;
  END LOOP;

  -- Notify admins if anything new
  IF inserted_count > 0 AND admin_ids IS NOT NULL AND array_length(admin_ids,1) > 0 THEN
    PERFORM public.notify_users(
      admin_ids,
      'Analytics anomalies detected',
      format('%s new anomaly alert(s) require review.', inserted_count),
      'warning',
      '/analytics/anomalies'
    );
  END IF;

  RETURN inserted_count;
END;
$function$;
