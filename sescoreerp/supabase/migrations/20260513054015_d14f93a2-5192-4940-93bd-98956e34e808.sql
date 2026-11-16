
-- =========================================================
-- Phase 4: Analytics + anomaly detection
-- =========================================================

-- ---------- Tables ----------
CREATE TABLE IF NOT EXISTS public.analytics_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL,                          -- e.g. 'ar_aging','fuel_deviation','po_grn_variance'
  severity text NOT NULL DEFAULT 'medium' CHECK (severity IN ('low','medium','high','critical')),
  entity_type text,
  entity_id uuid,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  metric text NOT NULL,
  value numeric,
  baseline_mean numeric,
  baseline_stddev numeric,
  z_score numeric,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','acknowledged','resolved')),
  resolved_by uuid,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_analytics_alerts_status ON public.analytics_alerts(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_alerts_kind ON public.analytics_alerts(kind, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_alerts_entity ON public.analytics_alerts(entity_type, entity_id);

CREATE TABLE IF NOT EXISTS public.analytics_refresh_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  view_name text NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  row_count bigint,
  error text
);
CREATE INDEX IF NOT EXISTS idx_analytics_refresh_log_started ON public.analytics_refresh_log(started_at DESC);

ALTER TABLE public.analytics_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analytics_refresh_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "aa_read" ON public.analytics_alerts;
CREATE POLICY "aa_read" ON public.analytics_alerts FOR SELECT TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'accounts'::app_role,'project_manager'::app_role]));

DROP POLICY IF EXISTS "aa_update" ON public.analytics_alerts;
CREATE POLICY "aa_update" ON public.analytics_alerts FOR UPDATE TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role]))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role]));

DROP POLICY IF EXISTS "arl_read" ON public.analytics_refresh_log;
CREATE POLICY "arl_read" ON public.analytics_refresh_log FOR SELECT TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role]));

-- ---------- Materialized Views ----------

DROP MATERIALIZED VIEW IF EXISTS public.mv_ar_aging CASCADE;
CREATE MATERIALIZED VIEW public.mv_ar_aging AS
SELECT
  i.id AS invoice_id,
  i.invoice_no,
  i.client_id,
  i.project_id,
  i.invoice_date,
  i.due_date,
  COALESCE(i.total,0) - COALESCE(i.paid_amount,0) AS outstanding,
  GREATEST(0, (CURRENT_DATE - COALESCE(i.due_date, i.invoice_date)))::int AS days_overdue,
  CASE
    WHEN COALESCE(i.due_date, i.invoice_date) >= CURRENT_DATE THEN '0_current'
    WHEN CURRENT_DATE - COALESCE(i.due_date, i.invoice_date) <= 30 THEN '1_30'
    WHEN CURRENT_DATE - COALESCE(i.due_date, i.invoice_date) <= 60 THEN '31_60'
    WHEN CURRENT_DATE - COALESCE(i.due_date, i.invoice_date) <= 90 THEN '61_90'
    ELSE '90_plus'
  END AS bucket
FROM public.gst_invoices i
WHERE i.doc_type = 'tax'
  AND COALESCE(i.total,0) - COALESCE(i.paid_amount,0) > 0;
CREATE INDEX IF NOT EXISTS idx_mv_ar_bucket ON public.mv_ar_aging(bucket);
CREATE INDEX IF NOT EXISTS idx_mv_ar_client ON public.mv_ar_aging(client_id);

DROP MATERIALIZED VIEW IF EXISTS public.mv_ap_aging CASCADE;
CREATE MATERIALIZED VIEW public.mv_ap_aging AS
SELECT
  v.id AS invoice_id,
  v.invoice_no,
  v.vendor_id,
  v.po_id,
  v.invoice_date,
  v.due_date,
  COALESCE(v.total_amount,0) AS outstanding,
  GREATEST(0, (CURRENT_DATE - COALESCE(v.due_date, v.invoice_date)))::int AS days_overdue,
  CASE
    WHEN COALESCE(v.due_date, v.invoice_date) >= CURRENT_DATE THEN '0_current'
    WHEN CURRENT_DATE - COALESCE(v.due_date, v.invoice_date) <= 30 THEN '1_30'
    WHEN CURRENT_DATE - COALESCE(v.due_date, v.invoice_date) <= 60 THEN '31_60'
    WHEN CURRENT_DATE - COALESCE(v.due_date, v.invoice_date) <= 90 THEN '61_90'
    ELSE '90_plus'
  END AS bucket
FROM public.vendor_invoices v
WHERE v.status NOT IN ('paid');
CREATE INDEX IF NOT EXISTS idx_mv_ap_bucket ON public.mv_ap_aging(bucket);
CREATE INDEX IF NOT EXISTS idx_mv_ap_vendor ON public.mv_ap_aging(vendor_id);

DROP MATERIALIZED VIEW IF EXISTS public.mv_po_grn_variance CASCADE;
CREATE MATERIALIZED VIEW public.mv_po_grn_variance AS
SELECT
  po.id AS po_id,
  po.po_no,
  po.vendor_id,
  po.project_id,
  po.po_date,
  COALESCE(po.grand_total,0) AS po_amount,
  COALESCE(SUM(gl.qty_received * COALESCE(gl.rate,0)), 0) AS grn_amount,
  COALESCE(po.grand_total,0) - COALESCE(SUM(gl.qty_received * COALESCE(gl.rate,0)), 0) AS variance_amount,
  CASE WHEN COALESCE(po.grand_total,0) > 0
    THEN ((COALESCE(po.grand_total,0) - COALESCE(SUM(gl.qty_received * COALESCE(gl.rate,0)), 0)) / po.grand_total) * 100
    ELSE 0 END AS variance_pct
FROM public.purchase_orders po
LEFT JOIN public.grns g ON g.po_id = po.id
LEFT JOIN public.grn_lines gl ON gl.grn_id = g.id
WHERE po.status::text IN ('approved','partial','received','closed')
GROUP BY po.id;
CREATE INDEX IF NOT EXISTS idx_mv_pogrn_var ON public.mv_po_grn_variance(variance_pct);

DROP MATERIALIZED VIEW IF EXISTS public.mv_attendance_daily CASCADE;
CREATE MATERIALIZED VIEW public.mv_attendance_daily AS
SELECT
  a.attendance_date AS day,
  COUNT(*) FILTER (WHERE a.status = 'present') AS present_count,
  COUNT(*) FILTER (WHERE a.status = 'absent') AS absent_count,
  COUNT(*) AS total_marked,
  AVG(COALESCE(a.total_hours,0))::numeric(5,2) AS avg_hours
FROM public.attendance a
WHERE a.attendance_date >= CURRENT_DATE - INTERVAL '120 days'
GROUP BY a.attendance_date;
CREATE INDEX IF NOT EXISTS idx_mv_att_day ON public.mv_attendance_daily(day);

DROP MATERIALIZED VIEW IF EXISTS public.mv_fuel_daily CASCADE;
CREATE MATERIALIZED VIEW public.mv_fuel_daily AS
SELECT
  f.equipment_id,
  f.log_date AS day,
  SUM(f.litres)::numeric(12,2) AS litres,
  SUM(COALESCE(f.amount,0))::numeric(14,2) AS amount
FROM public.equipment_fuel_logs f
WHERE f.log_date >= CURRENT_DATE - INTERVAL '120 days'
GROUP BY f.equipment_id, f.log_date;
CREATE INDEX IF NOT EXISTS idx_mv_fuel_eq ON public.mv_fuel_daily(equipment_id, day DESC);

DROP MATERIALIZED VIEW IF EXISTS public.mv_kpi_daily CASCADE;
CREATE MATERIALIZED VIEW public.mv_kpi_daily AS
SELECT
  CURRENT_DATE AS day,
  (SELECT COALESCE(SUM(outstanding),0) FROM public.mv_ar_aging) AS ar_outstanding,
  (SELECT COALESCE(SUM(outstanding),0) FROM public.mv_ap_aging) AS ap_outstanding,
  (SELECT COUNT(*) FROM public.mv_ar_aging WHERE bucket IN ('61_90','90_plus')) AS ar_overdue_count,
  (SELECT COUNT(*) FROM public.mv_ap_aging WHERE bucket IN ('61_90','90_plus')) AS ap_overdue_count,
  (SELECT COALESCE(SUM(grand_total),0) FROM public.purchase_orders WHERE po_date >= CURRENT_DATE - INTERVAL '30 days') AS po_30d,
  (SELECT COALESCE(SUM(total),0) FROM public.gst_invoices WHERE invoice_date >= CURRENT_DATE - INTERVAL '30 days') AS sales_30d;

-- ---------- Refresh function ----------
CREATE OR REPLACE FUNCTION public.refresh_analytics_views()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v text;
  views text[] := ARRAY['mv_ar_aging','mv_ap_aging','mv_po_grn_variance','mv_attendance_daily','mv_fuel_daily','mv_kpi_daily'];
  log_id uuid;
  result jsonb := '[]'::jsonb;
BEGIN
  FOREACH v IN ARRAY views LOOP
    INSERT INTO public.analytics_refresh_log(view_name) VALUES (v) RETURNING id INTO log_id;
    BEGIN
      EXECUTE format('REFRESH MATERIALIZED VIEW public.%I', v);
      UPDATE public.analytics_refresh_log SET finished_at = now() WHERE id = log_id;
      result := result || jsonb_build_object('view', v, 'ok', true);
    EXCEPTION WHEN OTHERS THEN
      UPDATE public.analytics_refresh_log SET finished_at = now(), error = SQLERRM WHERE id = log_id;
      result := result || jsonb_build_object('view', v, 'ok', false, 'error', SQLERRM);
    END;
  END LOOP;
  RETURN result;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.refresh_analytics_views() FROM PUBLIC, anon, authenticated;

-- ---------- Anomaly detection ----------
CREATE OR REPLACE FUNCTION public.detect_analytics_anomalies()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
      format('PO %s GRN variance %.1f%% (%.2f)', rec.po_no, rec.variance_pct, rec.variance_amount));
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
        format('Fuel %.1fL today vs mean %.1fL (z=%.2f)', rec.litres, rec.mean, rec.z));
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
        format('Attendance %s vs mean %.1f (z=%.2f)', rec.present_count, rec.mean, rec.z));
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
$$;

REVOKE EXECUTE ON FUNCTION public.detect_analytics_anomalies() FROM PUBLIC, anon, authenticated;

-- ---------- Resolve helper for UI ----------
CREATE OR REPLACE FUNCTION public.set_analytics_alert_status(_alert_id uuid, _status text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role]) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF _status NOT IN ('open','acknowledged','resolved') THEN
    RAISE EXCEPTION 'invalid status';
  END IF;
  UPDATE public.analytics_alerts
  SET status = _status,
      resolved_by = CASE WHEN _status = 'resolved' THEN auth.uid() ELSE resolved_by END,
      resolved_at = CASE WHEN _status = 'resolved' THEN now() ELSE resolved_at END
  WHERE id = _alert_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.set_analytics_alert_status(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_analytics_alert_status(uuid,text) TO authenticated;

-- Seed first refresh
SELECT public.refresh_analytics_views();
