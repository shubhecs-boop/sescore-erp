
-- 1. Subcontractor onboarding flag on vendors (reuse vendor master)
ALTER TABLE public.vendors
  ADD COLUMN IF NOT EXISTS is_subcontractor boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS onboarding_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS onboarded_at timestamptz,
  ADD COLUMN IF NOT EXISTS pan text,
  ADD COLUMN IF NOT EXISTS bank_account text,
  ADD COLUMN IF NOT EXISTS bank_ifsc text,
  ADD COLUMN IF NOT EXISTS msme_no text,
  ADD COLUMN IF NOT EXISTS default_retention_pct numeric(5,2) DEFAULT 5;

-- 2. Link work orders to subcontractor (vendor)
ALTER TABLE public.work_orders
  ADD COLUMN IF NOT EXISTS subcontractor_id uuid REFERENCES public.vendors(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS retention_pct numeric(5,2) DEFAULT 5,
  ADD COLUMN IF NOT EXISTS advance_amount numeric(14,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS advance_recovered numeric(14,2) DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_wo_subcon ON public.work_orders(subcontractor_id);

-- 3. Subcontractor RA / payment certificate
CREATE TABLE IF NOT EXISTS public.sc_ra_bills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_no text NOT NULL UNIQUE,
  wo_id uuid NOT NULL REFERENCES public.work_orders(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  subcontractor_id uuid REFERENCES public.vendors(id) ON DELETE SET NULL,
  bill_date date NOT NULL DEFAULT CURRENT_DATE,
  period_from date,
  period_to date,
  gross_certified numeric(14,2) NOT NULL DEFAULT 0,
  previous_certified numeric(14,2) NOT NULL DEFAULT 0,
  this_certified numeric(14,2) NOT NULL DEFAULT 0,
  retention_pct numeric(5,2) NOT NULL DEFAULT 5,
  retention_amount numeric(14,2) NOT NULL DEFAULT 0,
  back_charge_amount numeric(14,2) NOT NULL DEFAULT 0,
  advance_recovery numeric(14,2) NOT NULL DEFAULT 0,
  tds_amount numeric(14,2) NOT NULL DEFAULT 0,
  gst_amount numeric(14,2) NOT NULL DEFAULT 0,
  other_deductions numeric(14,2) NOT NULL DEFAULT 0,
  net_payable numeric(14,2) NOT NULL DEFAULT 0,
  amount_paid numeric(14,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'submitted', -- submitted | certified | paid | rejected
  certified_by uuid,
  certified_at timestamptz,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sc_ra_wo ON public.sc_ra_bills(wo_id);
CREATE INDEX IF NOT EXISTS idx_sc_ra_proj ON public.sc_ra_bills(project_id);
CREATE TRIGGER trg_sc_ra_bills_upd BEFORE UPDATE ON public.sc_ra_bills
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.sc_ra_bill_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sc_bill_id uuid NOT NULL REFERENCES public.sc_ra_bills(id) ON DELETE CASCADE,
  wo_line_id uuid REFERENCES public.work_order_lines(id) ON DELETE SET NULL,
  description text NOT NULL,
  uom text,
  cumulative_qty numeric(14,3) NOT NULL DEFAULT 0,
  previous_qty numeric(14,3) NOT NULL DEFAULT 0,
  this_qty numeric(14,3) NOT NULL DEFAULT 0,
  rate numeric(14,2) NOT NULL DEFAULT 0,
  amount numeric(14,2) NOT NULL DEFAULT 0,
  sort_order int DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_sc_ra_lines_bill ON public.sc_ra_bill_lines(sc_bill_id);

-- 4. Back-charges
CREATE TABLE IF NOT EXISTS public.sc_back_charges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  charge_no text NOT NULL UNIQUE,
  wo_id uuid REFERENCES public.work_orders(id) ON DELETE SET NULL,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  subcontractor_id uuid NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  charge_date date NOT NULL DEFAULT CURRENT_DATE,
  type text NOT NULL DEFAULT 'other', -- material | damage | labor | delay | rework | other
  description text NOT NULL,
  amount numeric(14,2) NOT NULL,
  status text NOT NULL DEFAULT 'pending', -- pending | applied | waived
  applied_to_bill_id uuid REFERENCES public.sc_ra_bills(id) ON DELETE SET NULL,
  applied_at timestamptz,
  evidence_url text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_bc_subcon ON public.sc_back_charges(subcontractor_id);
CREATE INDEX IF NOT EXISTS idx_bc_proj ON public.sc_back_charges(project_id);
CREATE TRIGGER trg_bc_upd BEFORE UPDATE ON public.sc_back_charges
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Retention release
CREATE TABLE IF NOT EXISTS public.sc_retention_releases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wo_id uuid NOT NULL REFERENCES public.work_orders(id) ON DELETE CASCADE,
  subcontractor_id uuid NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  release_date date NOT NULL DEFAULT CURRENT_DATE,
  amount numeric(14,2) NOT NULL,
  reason text NOT NULL DEFAULT 'completion', -- completion | dlp_expiry | partial | other
  reference text,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_retrel_wo ON public.sc_retention_releases(wo_id);

-- Enable RLS
ALTER TABLE public.sc_ra_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sc_ra_bill_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sc_back_charges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sc_retention_releases ENABLE ROW LEVEL SECURITY;

CREATE POLICY "sc_ra_r" ON public.sc_ra_bills FOR SELECT TO authenticated USING (true);
CREATE POLICY "sc_ra_w" ON public.sc_ra_bills FOR ALL TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','accounts']::app_role[]))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','accounts']::app_role[]));

CREATE POLICY "sc_ral_r" ON public.sc_ra_bill_lines FOR SELECT TO authenticated USING (true);
CREATE POLICY "sc_ral_w" ON public.sc_ra_bill_lines FOR ALL TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','accounts']::app_role[]))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','accounts']::app_role[]));

CREATE POLICY "bc_r" ON public.sc_back_charges FOR SELECT TO authenticated USING (true);
CREATE POLICY "bc_w" ON public.sc_back_charges FOR ALL TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','accounts']::app_role[]))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','accounts']::app_role[]));

CREATE POLICY "retrel_r" ON public.sc_retention_releases FOR SELECT TO authenticated USING (true);
CREATE POLICY "retrel_w" ON public.sc_retention_releases FOR ALL TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts']::app_role[]))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts']::app_role[]));

-- 6. Trigger: auto-compute net payable on sc_ra_bills
CREATE OR REPLACE FUNCTION public.sc_ra_compute()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.retention_amount := ROUND(COALESCE(NEW.this_certified,0) * COALESCE(NEW.retention_pct,0) / 100, 2);
  NEW.net_payable := COALESCE(NEW.this_certified,0)
                   + COALESCE(NEW.gst_amount,0)
                   - COALESCE(NEW.retention_amount,0)
                   - COALESCE(NEW.back_charge_amount,0)
                   - COALESCE(NEW.advance_recovery,0)
                   - COALESCE(NEW.tds_amount,0)
                   - COALESCE(NEW.other_deductions,0);
  RETURN NEW;
END;$$;
CREATE TRIGGER trg_sc_ra_compute BEFORE INSERT OR UPDATE ON public.sc_ra_bills
  FOR EACH ROW EXECUTE FUNCTION public.sc_ra_compute();

-- 7. Trigger: notify accounts on new SC RA bill
CREATE OR REPLACE FUNCTION public.notify_sc_ra_new()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.notify_role(
    'accounts'::app_role, 'subcontractor.ra_new',
    'New subcontractor RA bill ' || NEW.bill_no,
    'Net payable Rs ' || COALESCE(NEW.net_payable,0)::text,
    '/projects/' || NEW.project_id::text || '/sc-bills',
    'sc_ra_bills', NEW.id::text
  );
  RETURN NEW;
END;$$;
CREATE TRIGGER trg_notify_sc_ra AFTER INSERT ON public.sc_ra_bills
  FOR EACH ROW EXECUTE FUNCTION public.notify_sc_ra_new();

-- 8. Helper view: retention balance per WO
CREATE OR REPLACE VIEW public.v_sc_retention_balance AS
SELECT
  wo.id AS wo_id,
  wo.wo_no,
  wo.project_id,
  wo.subcontractor_id,
  COALESCE(SUM(b.retention_amount),0) AS retention_held,
  COALESCE((SELECT SUM(amount) FROM public.sc_retention_releases r WHERE r.wo_id = wo.id),0) AS retention_released,
  COALESCE(SUM(b.retention_amount),0) - COALESCE((SELECT SUM(amount) FROM public.sc_retention_releases r WHERE r.wo_id = wo.id),0) AS retention_balance
FROM public.work_orders wo
LEFT JOIN public.sc_ra_bills b ON b.wo_id = wo.id
GROUP BY wo.id;
