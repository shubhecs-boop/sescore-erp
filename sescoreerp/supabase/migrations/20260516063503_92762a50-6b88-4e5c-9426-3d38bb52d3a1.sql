
-- ============ vendor_users ============
CREATE TABLE IF NOT EXISTS public.vendor_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  vendor_id uuid NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'staff' CHECK (role IN ('owner','staff')),
  is_active boolean NOT NULL DEFAULT true,
  invited_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id)
);
CREATE INDEX IF NOT EXISTS idx_vendor_users_vendor ON public.vendor_users(vendor_id);

ALTER TABLE public.vendor_users ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_vendor_user(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT EXISTS (SELECT 1 FROM public.vendor_users WHERE user_id = _uid AND is_active)
$$;

CREATE OR REPLACE FUNCTION public.vendor_for_user(_uid uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT vendor_id FROM public.vendor_users WHERE user_id = _uid AND is_active LIMIT 1
$$;

CREATE POLICY vendor_users_self_read ON public.vendor_users FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()) OR public.has_any_role(auth.uid(), ARRAY['accounts','purchase_manager']::app_role[]));
CREATE POLICY vendor_users_admin_write ON public.vendor_users FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'purchase_manager'::app_role))
  WITH CHECK (public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'purchase_manager'::app_role));

CREATE TRIGGER trg_vendor_users_updated BEFORE UPDATE ON public.vendor_users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============ PO acknowledgement ============
ALTER TABLE public.purchase_orders
  ADD COLUMN IF NOT EXISTS po_acknowledged_at timestamptz,
  ADD COLUMN IF NOT EXISTS po_acknowledged_by uuid REFERENCES auth.users(id);

CREATE OR REPLACE FUNCTION public.acknowledge_po(_po_id uuid, _note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_vendor uuid;
BEGIN
  SELECT vendor_id INTO v_vendor FROM public.purchase_orders WHERE id = _po_id;
  IF v_vendor IS NULL THEN RAISE EXCEPTION 'PO not found'; END IF;
  IF public.vendor_for_user(auth.uid()) IS DISTINCT FROM v_vendor THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;
  UPDATE public.purchase_orders
     SET po_acknowledged_at = now(),
         po_acknowledged_by = auth.uid(),
         notes = COALESCE(notes,'') || CASE WHEN _note IS NULL THEN '' ELSE E'\n[Vendor ack] ' || _note END
   WHERE id = _po_id;
END $$;

-- ============ vendor_invoices: flag + vendor portal access ============
ALTER TABLE public.vendor_invoices
  ADD COLUMN IF NOT EXISTS uploaded_by_vendor boolean NOT NULL DEFAULT false;

-- ============ Replace open SELECT policies with scoped ones ============
-- rfqs
DROP POLICY IF EXISTS rfq_r ON public.rfqs;
CREATE POLICY rfqs_internal_read ON public.rfqs FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts','purchase_manager','project_manager','store_keeper','tender_manager']::app_role[]));
CREATE POLICY rfqs_vendor_read ON public.rfqs FOR SELECT TO authenticated
  USING (public.is_vendor_user(auth.uid()) AND status IN ('open','published','sent'));

-- rfq_responses
DROP POLICY IF EXISTS rfqr_r ON public.rfq_responses;
CREATE POLICY rfqr_internal_read ON public.rfq_responses FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts','purchase_manager','project_manager','tender_manager']::app_role[]));
CREATE POLICY rfqr_vendor_read ON public.rfq_responses FOR SELECT TO authenticated
  USING (vendor_id = public.vendor_for_user(auth.uid()));
CREATE POLICY rfqr_vendor_insert ON public.rfq_responses FOR INSERT TO authenticated
  WITH CHECK (vendor_id = public.vendor_for_user(auth.uid()));
CREATE POLICY rfqr_vendor_update ON public.rfq_responses FOR UPDATE TO authenticated
  USING (vendor_id = public.vendor_for_user(auth.uid()))
  WITH CHECK (vendor_id = public.vendor_for_user(auth.uid()));

-- purchase_orders
DROP POLICY IF EXISTS purchase_orders_read_all ON public.purchase_orders;
CREATE POLICY po_internal_read ON public.purchase_orders FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts','purchase_manager','project_manager','store_keeper','tender_manager','hr']::app_role[]));
CREATE POLICY po_vendor_read ON public.purchase_orders FOR SELECT TO authenticated
  USING (vendor_id = public.vendor_for_user(auth.uid()) AND status NOT IN ('draft'));

-- vendor_invoices
DROP POLICY IF EXISTS vinv_r ON public.vendor_invoices;
CREATE POLICY vinv_internal_read ON public.vendor_invoices FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts','purchase_manager','project_manager']::app_role[]));
CREATE POLICY vinv_vendor_read ON public.vendor_invoices FOR SELECT TO authenticated
  USING (vendor_id = public.vendor_for_user(auth.uid()));
CREATE POLICY vinv_vendor_insert ON public.vendor_invoices FOR INSERT TO authenticated
  WITH CHECK (
    vendor_id = public.vendor_for_user(auth.uid())
    AND uploaded_by_vendor = true
    AND status = 'pending'
  );

-- vendor_payments
DROP POLICY IF EXISTS vp_r ON public.vendor_payments;
CREATE POLICY vp_internal_read ON public.vendor_payments FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts','purchase_manager']::app_role[]));
CREATE POLICY vp_vendor_read ON public.vendor_payments FOR SELECT TO authenticated
  USING (vendor_id = public.vendor_for_user(auth.uid()));

-- vendors: allow vendor user to read own vendor row
CREATE POLICY vendors_self_read ON public.vendors FOR SELECT TO authenticated
  USING (id = public.vendor_for_user(auth.uid()));

-- ============ Storage bucket: vendor-invoices ============
INSERT INTO storage.buckets (id, name, public)
  VALUES ('vendor-invoices','vendor-invoices', false)
  ON CONFLICT (id) DO NOTHING;

CREATE POLICY "vendor invoices vendor read"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'vendor-invoices'
    AND (storage.foldername(name))[1] = public.vendor_for_user(auth.uid())::text
  );

CREATE POLICY "vendor invoices vendor write"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'vendor-invoices'
    AND (storage.foldername(name))[1] = public.vendor_for_user(auth.uid())::text
  );

CREATE POLICY "vendor invoices internal read"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'vendor-invoices'
    AND public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts','purchase_manager']::app_role[])
  );
