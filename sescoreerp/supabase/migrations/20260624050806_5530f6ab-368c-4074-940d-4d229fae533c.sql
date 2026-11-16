
-- 1. Retention alerts plumbing
ALTER TABLE public.document_retention
  ADD COLUMN IF NOT EXISTS last_alert_sent_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION public.scan_document_retention_expiry()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r RECORD;
  recipient RECORD;
  alerts_sent INT := 0;
  docs_flagged INT := 0;
  expired_now INT := 0;
BEGIN
  -- Mark fully expired
  UPDATE public.document_retention
     SET disposal_status = 'expired'
   WHERE expiry_date IS NOT NULL
     AND expiry_date < CURRENT_DATE
     AND disposal_status = 'active';
  GET DIAGNOSTICS expired_now = ROW_COUNT;

  -- Walk approaching-expiry rows
  FOR r IN
    SELECT dr.*, d.company_id, d.title
      FROM public.document_retention dr
      JOIN public.documents d ON d.id = dr.document_id
     WHERE dr.expiry_date IS NOT NULL
       AND dr.disposal_status IN ('active','flagged')
       AND dr.expiry_date - CURRENT_DATE <= dr.alert_days_before
       AND (dr.last_alert_sent_at IS NULL
            OR dr.last_alert_sent_at < now() - interval '20 hours')
  LOOP
    FOR recipient IN
      SELECT DISTINCT ur.user_id
        FROM public.user_roles ur
        JOIN public.profiles p ON p.id = ur.user_id
       WHERE p.company_id = r.company_id
         AND ur.role IN ('super_admin','admin','director','project_manager')
    LOOP
      INSERT INTO public.notifications (user_id, type, title, body, link, related_table, related_id)
      VALUES (
        recipient.user_id,
        'document_retention_expiry',
        'Document retention expiring: ' || COALESCE(r.title, 'Untitled'),
        'Expiry date ' || r.expiry_date::text || ' — review or dispose.',
        '/dms',
        'documents',
        r.document_id::text
      );
      alerts_sent := alerts_sent + 1;
    END LOOP;

    UPDATE public.document_retention
       SET last_alert_sent_at = now(),
           disposal_status = CASE
             WHEN r.expiry_date < CURRENT_DATE THEN 'expired'
             ELSE 'flagged'
           END
     WHERE id = r.id;
    docs_flagged := docs_flagged + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'expired', expired_now,
    'flagged', docs_flagged,
    'alerts_sent', alerts_sent,
    'ran_at', now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.scan_document_retention_expiry() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.scan_document_retention_expiry() TO service_role;

-- 2. Security fixes — replace cross-tenant SELECT-true policies
DROP POLICY IF EXISTS "Read indent lines" ON public.purchase_indent_lines;
CREATE POLICY "Read indent lines company" ON public.purchase_indent_lines
  FOR SELECT TO authenticated
  USING (
    is_global_viewer() OR EXISTS (
      SELECT 1 FROM public.purchase_indents pi
       WHERE pi.id = purchase_indent_lines.indent_id
         AND pi.company_id = current_company_id()
    )
  );

DROP POLICY IF EXISTS "Read po lines" ON public.purchase_order_lines;
CREATE POLICY "Read po lines company" ON public.purchase_order_lines
  FOR SELECT TO authenticated
  USING (
    is_global_viewer() OR EXISTS (
      SELECT 1 FROM public.purchase_orders po
       WHERE po.id = purchase_order_lines.po_id
         AND po.company_id = current_company_id()
    )
  );

DROP POLICY IF EXISTS "vs read" ON public.vendor_scorecards;
CREATE POLICY "vs read company" ON public.vendor_scorecards
  FOR SELECT TO authenticated
  USING (
    is_global_viewer() OR EXISTS (
      SELECT 1 FROM public.vendors v
       WHERE v.id = vendor_scorecards.vendor_id
         AND v.company_id = current_company_id()
    )
  );
