CREATE OR REPLACE VIEW public.sc_retention_summary
WITH (security_invoker = true) AS
SELECT
  wo.id                              AS wo_id,
  wo.wo_no,
  wo.project_id,
  wo.subcontractor_id,
  wo.status                          AS wo_status,
  wo.value                           AS wo_value,
  wo.retention_pct                   AS wo_retention_pct,
  COALESCE(b.retention_held, 0)      AS retention_held,
  COALESCE(r.retention_released, 0)  AS retention_released,
  COALESCE(b.retention_held, 0) - COALESCE(r.retention_released, 0) AS retention_outstanding,
  COALESCE(b.this_certified_total, 0) AS gross_certified_total,
  COALESCE(b.bills_count, 0)         AS bills_count,
  GREATEST(b.last_bill_date, r.last_release_date) AS last_activity
FROM public.work_orders wo
LEFT JOIN (
  SELECT wo_id,
         SUM(retention_amount) AS retention_held,
         SUM(this_certified)   AS this_certified_total,
         COUNT(*)              AS bills_count,
         MAX(bill_date)        AS last_bill_date
  FROM public.sc_ra_bills
  GROUP BY wo_id
) b ON b.wo_id = wo.id
LEFT JOIN (
  SELECT wo_id,
         SUM(amount) AS retention_released,
         MAX(release_date) AS last_release_date
  FROM public.sc_retention_releases
  GROUP BY wo_id
) r ON r.wo_id = wo.id;

GRANT SELECT ON public.sc_retention_summary TO authenticated;