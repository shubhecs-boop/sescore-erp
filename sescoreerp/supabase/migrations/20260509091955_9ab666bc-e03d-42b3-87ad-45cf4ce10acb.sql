CREATE OR REPLACE FUNCTION public.scan_overdue_invoices()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  recipients uuid[];
  ar_count int := 0;
  ap_count int := 0;
  rec record;
  due_amt numeric;
  days_late int;
  ntype text;
  ntitle text;
  nbody text;
  cooldown interval := interval '7 days';
BEGIN
  SELECT array_agg(DISTINCT user_id) INTO recipients
  FROM public.user_roles WHERE role IN ('super_admin','admin','accounts');

  IF recipients IS NULL OR array_length(recipients,1) IS NULL THEN
    RETURN jsonb_build_object('ar', 0, 'ap', 0, 'note', 'no recipients');
  END IF;

  -- AR (sales invoices)
  FOR rec IN
    SELECT id, invoice_no, total, paid_amount, due_date
    FROM public.gst_invoices
    WHERE due_date IS NOT NULL
      AND due_date < CURRENT_DATE
      AND status NOT IN ('paid','cancelled')
  LOOP
    due_amt := COALESCE(rec.total,0) - COALESCE(rec.paid_amount,0);
    IF due_amt <= 0 THEN CONTINUE; END IF;
    days_late := (CURRENT_DATE - rec.due_date);

    IF days_late <= 30 THEN
      ntype := 'finance.ar_overdue';
    ELSIF days_late <= 60 THEN
      ntype := 'finance.ar_overdue_medium';
    ELSE
      -- >60d handled by scan_finance_alerts
      CONTINUE;
    END IF;

    -- 7-day cooldown per invoice & type
    IF EXISTS (
      SELECT 1 FROM public.notifications
      WHERE type = ntype
        AND related_table = 'gst_invoices'
        AND related_id = rec.id::text
        AND created_at > now() - cooldown
    ) THEN CONTINUE; END IF;

    ntitle := 'AR overdue: ' || rec.invoice_no;
    nbody := 'Rs ' || to_char(due_amt, 'FM999G999G999D00') || ' overdue by ' || days_late || ' day(s)';
    PERFORM public.notify_users(recipients, ntype, ntitle, nbody,
      '/finance/aging', 'gst_invoices', rec.id::text);
    ar_count := ar_count + 1;
  END LOOP;

  -- AP (vendor invoices)
  FOR rec IN
    SELECT id, invoice_no, total_amount, due_date
    FROM public.vendor_invoices
    WHERE due_date IS NOT NULL
      AND due_date < CURRENT_DATE
      AND status <> 'paid'
  LOOP
    days_late := (CURRENT_DATE - rec.due_date);
    IF days_late <= 30 THEN
      ntype := 'finance.ap_overdue';
    ELSIF days_late <= 60 THEN
      ntype := 'finance.ap_overdue_medium';
    ELSE
      CONTINUE;
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.notifications
      WHERE type = ntype
        AND related_table = 'vendor_invoices'
        AND related_id = rec.id::text
        AND created_at > now() - cooldown
    ) THEN CONTINUE; END IF;

    ntitle := 'AP overdue: ' || rec.invoice_no;
    nbody := 'Rs ' || to_char(COALESCE(rec.total_amount,0), 'FM999G999G999D00') || ' payable, overdue by ' || days_late || ' day(s)';
    PERFORM public.notify_users(recipients, ntype, ntitle, nbody,
      '/finance/bills', 'vendor_invoices', rec.id::text);
    ap_count := ap_count + 1;
  END LOOP;

  RETURN jsonb_build_object('ar', ar_count, 'ap', ap_count, 'scanned_at', now());
END;
$$;