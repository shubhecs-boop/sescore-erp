
-- Document type + T&C support for sales invoices
ALTER TABLE public.gst_invoices
  ADD COLUMN IF NOT EXISTS doc_type text NOT NULL DEFAULT 'tax',
  ADD COLUMN IF NOT EXISTS terms text,
  ADD COLUMN IF NOT EXISTS converted_to_invoice_id uuid REFERENCES public.gst_invoices(id) ON DELETE SET NULL;

ALTER TABLE public.gst_invoices DROP CONSTRAINT IF EXISTS gst_invoices_doc_type_check;
ALTER TABLE public.gst_invoices ADD CONSTRAINT gst_invoices_doc_type_check
  CHECK (doc_type IN ('tax','proforma'));

CREATE INDEX IF NOT EXISTS idx_gst_invoices_doc_type ON public.gst_invoices(doc_type);

-- Reusable T&C templates for invoices/proformas
CREATE TABLE IF NOT EXISTS public.invoice_terms_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  doc_type text NOT NULL DEFAULT 'tax' CHECK (doc_type IN ('tax','proforma','both')),
  body text NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.invoice_terms_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS itt_r ON public.invoice_terms_templates;
CREATE POLICY itt_r ON public.invoice_terms_templates FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS itt_w ON public.invoice_terms_templates;
CREATE POLICY itt_w ON public.invoice_terms_templates
  TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts']::app_role[]));

DROP TRIGGER IF EXISTS trg_itt_upd ON public.invoice_terms_templates;
CREATE TRIGGER trg_itt_upd BEFORE UPDATE ON public.invoice_terms_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.invoice_terms_templates (name, doc_type, body, is_default) VALUES
  ('Standard Tax Invoice', 'tax',
   E'1. Payment due within the agreed credit period from invoice date.\n2. Interest @ 18% p.a. on overdue amounts.\n3. Goods/services once accepted will not be taken back.\n4. All disputes subject to jurisdiction of company''s registered office.\n5. E. & O.E. — Errors and omissions excepted.', true),
  ('Pro-forma — 50% Advance', 'proforma',
   E'1. This is a Pro-forma Invoice and not a tax invoice.\n2. 50% advance payable on acceptance; balance before dispatch/handover.\n3. Prices valid for 30 days from the date of this pro-forma.\n4. GST as applicable on the date of supply.\n5. Tax invoice will be raised on receipt of advance.', true),
  ('Pro-forma — 100% Advance', 'proforma',
   E'1. This is a Pro-forma Invoice and not a tax invoice.\n2. 100% advance payment required to confirm the order.\n3. Prices valid for 15 days from date of this pro-forma.\n4. Delivery within agreed timelines from receipt of payment.\n5. Tax invoice will be issued post receipt of payment.', false)
ON CONFLICT DO NOTHING;
