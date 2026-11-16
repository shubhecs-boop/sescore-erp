
-- WORK ORDER LINES
CREATE TABLE IF NOT EXISTS public.work_order_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wo_id UUID NOT NULL REFERENCES public.work_orders(id) ON DELETE CASCADE,
  boq_item_id UUID REFERENCES public.boq_items(id) ON DELETE SET NULL,
  description TEXT NOT NULL,
  uom TEXT,
  awarded_qty NUMERIC(14,3) NOT NULL DEFAULT 0,
  awarded_rate NUMERIC(14,2) NOT NULL DEFAULT 0,
  executed_qty NUMERIC(14,3) NOT NULL DEFAULT 0,
  sort_order INT DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.work_order_lines ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "wo_lines_r" ON public.work_order_lines;
DROP POLICY IF EXISTS "wo_lines_w" ON public.work_order_lines;
CREATE POLICY "wo_lines_r" ON public.work_order_lines FOR SELECT TO authenticated USING (true);
CREATE POLICY "wo_lines_w" ON public.work_order_lines FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager']::app_role[]));
CREATE INDEX IF NOT EXISTS idx_wo_lines_wo ON public.work_order_lines(wo_id);

-- PROJECT MILESTONES
CREATE TABLE IF NOT EXISTS public.project_milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  target_date DATE,
  weightage_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
  completion_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  notes TEXT,
  sort_order INT DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.project_milestones ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "milestones_r" ON public.project_milestones;
DROP POLICY IF EXISTS "milestones_w" ON public.project_milestones;
CREATE POLICY "milestones_r" ON public.project_milestones FOR SELECT TO authenticated USING (true);
CREATE POLICY "milestones_w" ON public.project_milestones FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager']::app_role[]));
DROP TRIGGER IF EXISTS trg_milestones ON public.project_milestones;
CREATE TRIGGER trg_milestones BEFORE UPDATE ON public.project_milestones FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE INDEX IF NOT EXISTS idx_milestones_project ON public.project_milestones(project_id);

CREATE OR REPLACE FUNCTION public.rollup_project_progress()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE pid uuid; pct numeric;
BEGIN
  pid := COALESCE(NEW.project_id, OLD.project_id);
  SELECT COALESCE(ROUND(SUM(weightage_pct * completion_pct) / NULLIF(SUM(weightage_pct), 0)), 0)
    INTO pct FROM public.project_milestones WHERE project_id = pid;
  UPDATE public.projects SET progress_pct = LEAST(100, GREATEST(0, COALESCE(pct,0)::int)) WHERE id = pid;
  RETURN COALESCE(NEW, OLD);
END;$$;
DROP TRIGGER IF EXISTS trg_milestone_rollup ON public.project_milestones;
CREATE TRIGGER trg_milestone_rollup AFTER INSERT OR UPDATE OR DELETE ON public.project_milestones
  FOR EACH ROW EXECUTE FUNCTION public.rollup_project_progress();

-- EXTEND existing ra_bills
ALTER TABLE public.ra_bills ADD COLUMN IF NOT EXISTS period_from DATE;
ALTER TABLE public.ra_bills ADD COLUMN IF NOT EXISTS period_to DATE;
ALTER TABLE public.ra_bills ADD COLUMN IF NOT EXISTS gross_value NUMERIC(14,2) NOT NULL DEFAULT 0;
ALTER TABLE public.ra_bills ADD COLUMN IF NOT EXISTS mobilization_recovery NUMERIC(14,2) NOT NULL DEFAULT 0;
ALTER TABLE public.ra_bills ADD COLUMN IF NOT EXISTS net_payable NUMERIC(14,2) NOT NULL DEFAULT 0;
ALTER TABLE public.ra_bills ADD COLUMN IF NOT EXISTS invoice_id UUID REFERENCES public.gst_invoices(id) ON DELETE SET NULL;
ALTER TABLE public.ra_bills ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE public.ra_bills ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id);
ALTER TABLE public.ra_bills ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
DROP TRIGGER IF EXISTS trg_ra_bills ON public.ra_bills;
CREATE TRIGGER trg_ra_bills BEFORE UPDATE ON public.ra_bills FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.ra_bill_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ra_bill_id UUID NOT NULL REFERENCES public.ra_bills(id) ON DELETE CASCADE,
  boq_item_id UUID REFERENCES public.boq_items(id) ON DELETE SET NULL,
  description TEXT NOT NULL,
  uom TEXT,
  cumulative_qty NUMERIC(14,3) NOT NULL DEFAULT 0,
  previous_qty NUMERIC(14,3) NOT NULL DEFAULT 0,
  this_qty NUMERIC(14,3) NOT NULL DEFAULT 0,
  rate NUMERIC(14,2) NOT NULL DEFAULT 0,
  amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  sort_order INT DEFAULT 0
);
ALTER TABLE public.ra_bill_lines ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ra_lines_r" ON public.ra_bill_lines;
DROP POLICY IF EXISTS "ra_lines_w" ON public.ra_bill_lines;
CREATE POLICY "ra_lines_r" ON public.ra_bill_lines FOR SELECT TO authenticated USING (true);
CREATE POLICY "ra_lines_w" ON public.ra_bill_lines FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','accounts']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','accounts']::app_role[]));
CREATE INDEX IF NOT EXISTS idx_ra_lines_bill ON public.ra_bill_lines(ra_bill_id);

-- DAILY SITE REPORTS
CREATE TABLE IF NOT EXISTS public.daily_site_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  report_date DATE NOT NULL,
  weather TEXT,
  manpower JSONB DEFAULT '{}'::jsonb,
  work_done TEXT,
  issues TEXT,
  next_day_plan TEXT,
  photo_paths TEXT[] DEFAULT '{}'::text[],
  status TEXT NOT NULL DEFAULT 'submitted',
  submitted_by UUID REFERENCES auth.users(id),
  approved_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (project_id, report_date)
);
ALTER TABLE public.daily_site_reports ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "dsr_r" ON public.daily_site_reports;
DROP POLICY IF EXISTS "dsr_w" ON public.daily_site_reports;
CREATE POLICY "dsr_r" ON public.daily_site_reports FOR SELECT TO authenticated USING (true);
CREATE POLICY "dsr_w" ON public.daily_site_reports FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','site_engineer']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','site_engineer']::app_role[]));
DROP TRIGGER IF EXISTS trg_dsr ON public.daily_site_reports;
CREATE TRIGGER trg_dsr BEFORE UPDATE ON public.daily_site_reports FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE INDEX IF NOT EXISTS idx_dsr_project_date ON public.daily_site_reports(project_id, report_date DESC);
