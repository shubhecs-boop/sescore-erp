
-- EMD / BG instruments
CREATE TABLE public.tender_emd_bg (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tender_id uuid NOT NULL,
  instrument_type text NOT NULL DEFAULT 'EMD',
  reference_no text,
  bank_name text,
  amount numeric,
  issue_date date,
  validity_date date,
  status text NOT NULL DEFAULT 'active',
  beneficiary text,
  remarks text,
  released_on date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.tender_emd_bg ENABLE ROW LEVEL SECURITY;
CREATE POLICY emd_read_all ON public.tender_emd_bg FOR SELECT TO authenticated USING (true);
CREATE POLICY emd_priv_write ON public.tender_emd_bg FOR ALL TO authenticated
  USING (is_admin(auth.uid()) OR has_role(auth.uid(),'tender_manager') OR has_role(auth.uid(),'accounts'))
  WITH CHECK (is_admin(auth.uid()) OR has_role(auth.uid(),'tender_manager') OR has_role(auth.uid(),'accounts'));
CREATE INDEX idx_emd_tender ON public.tender_emd_bg(tender_id);
CREATE INDEX idx_emd_validity ON public.tender_emd_bg(validity_date);
CREATE TRIGGER trg_emd_updated BEFORE UPDATE ON public.tender_emd_bg FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- OEM Compliance matrix
CREATE TABLE public.tender_oem_compliance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tender_id uuid NOT NULL,
  sl_no integer,
  item_description text NOT NULL,
  required_make text,
  offered_make text,
  model_no text,
  certificate_url text,
  compliance text NOT NULL DEFAULT 'pending',
  deviation_remarks text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.tender_oem_compliance ENABLE ROW LEVEL SECURITY;
CREATE POLICY oem_read_all ON public.tender_oem_compliance FOR SELECT TO authenticated USING (true);
CREATE POLICY oem_priv_write ON public.tender_oem_compliance FOR ALL TO authenticated
  USING (is_admin(auth.uid()) OR has_role(auth.uid(),'tender_manager') OR has_role(auth.uid(),'project_manager'))
  WITH CHECK (is_admin(auth.uid()) OR has_role(auth.uid(),'tender_manager') OR has_role(auth.uid(),'project_manager'));
CREATE INDEX idx_oem_tender ON public.tender_oem_compliance(tender_id);
CREATE TRIGGER trg_oem_updated BEFORE UPDATE ON public.tender_oem_compliance FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Technical / Pre-bid Queries
CREATE TABLE public.tender_queries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tender_id uuid NOT NULL,
  query_type text NOT NULL DEFAULT 'technical',
  query_text text NOT NULL,
  raised_by uuid,
  raised_on date NOT NULL DEFAULT CURRENT_DATE,
  due_date date,
  response_text text,
  responded_on date,
  status text NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.tender_queries ENABLE ROW LEVEL SECURITY;
CREATE POLICY q_read_all ON public.tender_queries FOR SELECT TO authenticated USING (true);
CREATE POLICY q_priv_write ON public.tender_queries FOR ALL TO authenticated
  USING (is_admin(auth.uid()) OR has_role(auth.uid(),'tender_manager') OR has_role(auth.uid(),'project_manager'))
  WITH CHECK (is_admin(auth.uid()) OR has_role(auth.uid(),'tender_manager') OR has_role(auth.uid(),'project_manager'));
CREATE INDEX idx_q_tender ON public.tender_queries(tender_id);
CREATE TRIGGER trg_q_updated BEFORE UPDATE ON public.tender_queries FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- BOQ Comparison (vendor quotes vs estimate per BOQ)
CREATE TABLE public.boq_comparisons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  boq_id uuid NOT NULL,
  vendor_id uuid,
  vendor_name text,
  total_quoted numeric DEFAULT 0,
  variance_pct numeric,
  notes text,
  is_selected boolean DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.boq_comparisons ENABLE ROW LEVEL SECURITY;
CREATE POLICY bc_read_all ON public.boq_comparisons FOR SELECT TO authenticated USING (true);
CREATE POLICY bc_priv_write ON public.boq_comparisons FOR ALL TO authenticated
  USING (is_admin(auth.uid()) OR has_role(auth.uid(),'tender_manager') OR has_role(auth.uid(),'purchase_manager'))
  WITH CHECK (is_admin(auth.uid()) OR has_role(auth.uid(),'tender_manager') OR has_role(auth.uid(),'purchase_manager'));
CREATE INDEX idx_bc_boq ON public.boq_comparisons(boq_id);
