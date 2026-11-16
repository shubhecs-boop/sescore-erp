-- Vendor invoices for 3-way match (PO ↔ GRN ↔ Invoice)
CREATE TABLE IF NOT EXISTS public.vendor_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id uuid NOT NULL REFERENCES public.vendors(id),
  po_id uuid REFERENCES public.purchase_orders(id),
  grn_id uuid REFERENCES public.grns(id),
  invoice_no text NOT NULL,
  invoice_date date NOT NULL DEFAULT CURRENT_DATE,
  basic_amount numeric(14,2) NOT NULL DEFAULT 0,
  gst_amount numeric(14,2) NOT NULL DEFAULT 0,
  total_amount numeric(14,2) NOT NULL DEFAULT 0,
  due_date date,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','matched','disputed','paid','partial')),
  match_status text NOT NULL DEFAULT 'unmatched' CHECK (match_status IN ('unmatched','matched','variance')),
  variance_amount numeric(14,2) DEFAULT 0,
  notes text,
  file_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid
);
CREATE INDEX IF NOT EXISTS idx_vinv_vendor ON public.vendor_invoices(vendor_id);
CREATE INDEX IF NOT EXISTS idx_vinv_po ON public.vendor_invoices(po_id);
CREATE INDEX IF NOT EXISTS idx_vinv_grn ON public.vendor_invoices(grn_id);
CREATE INDEX IF NOT EXISTS idx_vinv_due ON public.vendor_invoices(due_date);
CREATE UNIQUE INDEX IF NOT EXISTS uq_vinv_vendor_no ON public.vendor_invoices(vendor_id, invoice_no);

ALTER TABLE public.vendor_invoices ENABLE ROW LEVEL SECURITY;

CREATE POLICY "vinv_r" ON public.vendor_invoices FOR SELECT TO authenticated USING (true);
CREATE POLICY "vinv_w" ON public.vendor_invoices FOR ALL TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'accounts'::app_role,'purchase_manager'::app_role]))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'accounts'::app_role,'purchase_manager'::app_role]));

CREATE TRIGGER vinv_set_updated BEFORE UPDATE ON public.vendor_invoices
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Audit trigger: log all changes to procurement-critical tables into audit_log
CREATE OR REPLACE FUNCTION public.log_procurement_audit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.audit_log (user_id, action, table_name, record_id, details)
  VALUES (
    auth.uid(),
    TG_OP,
    TG_TABLE_NAME,
    COALESCE(NEW.id::text, OLD.id::text),
    CASE TG_OP
      WHEN 'INSERT' THEN jsonb_build_object('new', to_jsonb(NEW))
      WHEN 'UPDATE' THEN jsonb_build_object('old', to_jsonb(OLD), 'new', to_jsonb(NEW))
      WHEN 'DELETE' THEN jsonb_build_object('old', to_jsonb(OLD))
    END
  );
  RETURN COALESCE(NEW, OLD);
END;$$;

DROP TRIGGER IF EXISTS audit_vendor_invoices ON public.vendor_invoices;
CREATE TRIGGER audit_vendor_invoices AFTER INSERT OR UPDATE OR DELETE ON public.vendor_invoices
  FOR EACH ROW EXECUTE FUNCTION public.log_procurement_audit();

DROP TRIGGER IF EXISTS audit_vendor_payments ON public.vendor_payments;
CREATE TRIGGER audit_vendor_payments AFTER INSERT OR UPDATE OR DELETE ON public.vendor_payments
  FOR EACH ROW EXECUTE FUNCTION public.log_procurement_audit();

DROP TRIGGER IF EXISTS audit_purchase_orders ON public.purchase_orders;
CREATE TRIGGER audit_purchase_orders AFTER INSERT OR UPDATE OR DELETE ON public.purchase_orders
  FOR EACH ROW EXECUTE FUNCTION public.log_procurement_audit();

DROP TRIGGER IF EXISTS audit_grns ON public.grns;
CREATE TRIGGER audit_grns AFTER INSERT OR UPDATE OR DELETE ON public.grns
  FOR EACH ROW EXECUTE FUNCTION public.log_procurement_audit();