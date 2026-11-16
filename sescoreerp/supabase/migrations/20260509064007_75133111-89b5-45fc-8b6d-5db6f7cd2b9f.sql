
ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS state_code text,
  ADD COLUMN IF NOT EXISTS pan text;

ALTER TABLE public.gst_invoices
  ADD COLUMN IF NOT EXISTS due_date date,
  ADD COLUMN IF NOT EXISTS paid_amount numeric(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS place_of_supply text,
  ADD COLUMN IF NOT EXISTS gst_mode text NOT NULL DEFAULT 'intra' CHECK (gst_mode IN ('intra','inter','exempt')),
  ADD COLUMN IF NOT EXISTS notes text,
  ADD COLUMN IF NOT EXISTS project_ref text;

CREATE TABLE IF NOT EXISTS public.gst_invoice_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.gst_invoices(id) ON DELETE CASCADE,
  line_no int NOT NULL DEFAULT 1,
  description text NOT NULL,
  hsn_sac text,
  qty numeric(14,3) NOT NULL DEFAULT 1,
  rate numeric(14,2) NOT NULL DEFAULT 0,
  gst_rate numeric(5,2) NOT NULL DEFAULT 18,
  taxable numeric(14,2) NOT NULL DEFAULT 0,
  cgst numeric(14,2) NOT NULL DEFAULT 0,
  sgst numeric(14,2) NOT NULL DEFAULT 0,
  igst numeric(14,2) NOT NULL DEFAULT 0,
  total numeric(14,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_gil_inv ON public.gst_invoice_lines(invoice_id);
ALTER TABLE public.gst_invoice_lines ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gil_r ON public.gst_invoice_lines;
DROP POLICY IF EXISTS gil_w ON public.gst_invoice_lines;
CREATE POLICY gil_r ON public.gst_invoice_lines FOR SELECT TO authenticated USING (true);
CREATE POLICY gil_w ON public.gst_invoice_lines TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'accounts'::app_role]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'accounts'::app_role]));

CREATE TABLE IF NOT EXISTS public.invoice_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.gst_invoices(id) ON DELETE CASCADE,
  receipt_no text,
  receipt_date date NOT NULL DEFAULT CURRENT_DATE,
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  mode text NOT NULL DEFAULT 'bank' CHECK (mode IN ('bank','cash','upi','cheque','neft','rtgs','imps','card','other')),
  bank_account_id uuid,
  reference text,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ir_inv ON public.invoice_receipts(invoice_id);
ALTER TABLE public.invoice_receipts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ir_r ON public.invoice_receipts;
DROP POLICY IF EXISTS ir_w ON public.invoice_receipts;
CREATE POLICY ir_r ON public.invoice_receipts FOR SELECT TO authenticated USING (true);
CREATE POLICY ir_w ON public.invoice_receipts TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'accounts'::app_role]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'accounts'::app_role]));

CREATE TABLE IF NOT EXISTS public.bill_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id uuid NOT NULL REFERENCES public.vendor_invoices(id) ON DELETE CASCADE,
  payment_date date NOT NULL DEFAULT CURRENT_DATE,
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  mode text NOT NULL DEFAULT 'bank' CHECK (mode IN ('bank','cash','upi','cheque','neft','rtgs','imps','card','other')),
  bank_account_id uuid,
  reference text,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_bp_bill ON public.bill_payments(bill_id);
ALTER TABLE public.bill_payments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS bp_r ON public.bill_payments;
DROP POLICY IF EXISTS bp_w ON public.bill_payments;
CREATE POLICY bp_r ON public.bill_payments FOR SELECT TO authenticated USING (true);
CREATE POLICY bp_w ON public.bill_payments TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'accounts'::app_role]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'accounts'::app_role]));

CREATE TABLE IF NOT EXISTS public.bank_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  bank_name text,
  account_no text,
  ifsc text,
  branch text,
  opening_balance numeric(14,2) NOT NULL DEFAULT 0,
  account_id uuid REFERENCES public.chart_of_accounts(id),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.bank_accounts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ba_r ON public.bank_accounts;
DROP POLICY IF EXISTS ba_w ON public.bank_accounts;
CREATE POLICY ba_r ON public.bank_accounts FOR SELECT TO authenticated USING (true);
CREATE POLICY ba_w ON public.bank_accounts TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'accounts'::app_role]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'accounts'::app_role]));
DROP TRIGGER IF EXISTS ba_set_updated ON public.bank_accounts;
CREATE TRIGGER ba_set_updated BEFORE UPDATE ON public.bank_accounts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.rollup_invoice_paid()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  inv_id uuid;
  total_paid numeric(14,2);
  inv_total numeric(14,2);
BEGIN
  inv_id := COALESCE(NEW.invoice_id, OLD.invoice_id);
  SELECT COALESCE(SUM(amount),0) INTO total_paid FROM public.invoice_receipts WHERE invoice_id = inv_id;
  SELECT total INTO inv_total FROM public.gst_invoices WHERE id = inv_id;
  UPDATE public.gst_invoices
    SET paid_amount = total_paid,
        status = CASE
          WHEN total_paid >= COALESCE(inv_total,0) AND COALESCE(inv_total,0) > 0 THEN 'paid'
          WHEN total_paid > 0 THEN 'partial'
          ELSE status
        END,
        updated_at = now()
    WHERE id = inv_id;
  RETURN COALESCE(NEW, OLD);
END;$$;
DROP TRIGGER IF EXISTS trg_rollup_inv_paid ON public.invoice_receipts;
CREATE TRIGGER trg_rollup_inv_paid AFTER INSERT OR UPDATE OR DELETE ON public.invoice_receipts
  FOR EACH ROW EXECUTE FUNCTION public.rollup_invoice_paid();

CREATE OR REPLACE FUNCTION public.rollup_bill_paid()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  bid uuid;
  paid numeric(14,2);
  total numeric(14,2);
BEGIN
  bid := COALESCE(NEW.bill_id, OLD.bill_id);
  SELECT COALESCE(SUM(amount),0) INTO paid FROM public.bill_payments WHERE bill_id = bid;
  SELECT total_amount INTO total FROM public.vendor_invoices WHERE id = bid;
  UPDATE public.vendor_invoices
    SET status = CASE
          WHEN paid >= COALESCE(total,0) AND COALESCE(total,0) > 0 THEN 'paid'
          WHEN paid > 0 THEN 'partial'
          ELSE status
        END,
        updated_at = now()
    WHERE id = bid;
  RETURN COALESCE(NEW, OLD);
END;$$;
DROP TRIGGER IF EXISTS trg_rollup_bill_paid ON public.bill_payments;
CREATE TRIGGER trg_rollup_bill_paid AFTER INSERT OR UPDATE OR DELETE ON public.bill_payments
  FOR EACH ROW EXECUTE FUNCTION public.rollup_bill_paid();

INSERT INTO public.chart_of_accounts(code,name,type,is_active) VALUES
  ('1100','Accounts Receivable','asset',true),
  ('1200','Bank Accounts','asset',true),
  ('1210','Cash in Hand','asset',true),
  ('2100','Accounts Payable','liability',true),
  ('2210','GST Output Payable','liability',true),
  ('2220','GST Input Credit','asset',true),
  ('4100','Sales Revenue','income',true)
ON CONFLICT (code) DO NOTHING;
