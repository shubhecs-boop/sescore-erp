CREATE TABLE public.snag_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID, snag_no TEXT NOT NULL, title TEXT NOT NULL,
  description TEXT, location TEXT, trade TEXT,
  priority TEXT NOT NULL DEFAULT 'medium',
  status TEXT NOT NULL DEFAULT 'open',
  raised_by UUID, raised_on DATE NOT NULL DEFAULT CURRENT_DATE,
  assigned_to UUID, target_date DATE, closed_on DATE, photo_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_snag_project ON public.snag_items(project_id);

CREATE TABLE public.drawing_register (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID, drawing_no TEXT NOT NULL, title TEXT NOT NULL,
  discipline TEXT, current_revision TEXT NOT NULL DEFAULT 'R0',
  status TEXT NOT NULL DEFAULT 'for_construction',
  issued_date DATE, received_date DATE, file_url TEXT, remarks TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_drawing_project ON public.drawing_register(project_id);

CREATE TABLE public.drawing_revisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  drawing_id UUID NOT NULL REFERENCES public.drawing_register(id) ON DELETE CASCADE,
  revision TEXT NOT NULL, issued_date DATE, changes TEXT, file_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.bbs_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID, drawing_id UUID,
  member TEXT NOT NULL, bar_mark TEXT NOT NULL,
  diameter_mm NUMERIC NOT NULL, shape_code TEXT,
  cut_length_mm NUMERIC NOT NULL DEFAULT 0,
  qty INT NOT NULL DEFAULT 0,
  unit_weight_kg_per_m NUMERIC NOT NULL DEFAULT 0,
  total_weight_kg NUMERIC GENERATED ALWAYS AS (qty * (cut_length_mm/1000.0) * unit_weight_kg_per_m) STORED,
  remarks TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_bbs_project ON public.bbs_entries(project_id);

CREATE TABLE public.material_reconciliation (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID, period_month DATE NOT NULL,
  item_id UUID, item_name TEXT NOT NULL, uom TEXT,
  theoretical_qty NUMERIC NOT NULL DEFAULT 0,
  actual_qty NUMERIC NOT NULL DEFAULT 0,
  variance_qty NUMERIC GENERATED ALWAYS AS (actual_qty - theoretical_qty) STORED,
  rate NUMERIC NOT NULL DEFAULT 0,
  variance_value NUMERIC GENERATED ALWAYS AS ((actual_qty - theoretical_qty) * rate) STORED,
  remarks TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_matrecon_project ON public.material_reconciliation(project_id, period_month);

CREATE TABLE public.project_handover (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL, item TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'documents',
  status TEXT NOT NULL DEFAULT 'pending',
  responsible UUID, due_date DATE, completed_on DATE, remarks TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_handover_project ON public.project_handover(project_id);

ALTER TABLE public.snag_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drawing_register ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drawing_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bbs_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.material_reconciliation ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_handover ENABLE ROW LEVEL SECURITY;

CREATE POLICY "r" ON public.snag_items FOR SELECT TO authenticated USING (true);
CREATE POLICY "w" ON public.snag_items FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin'::app_role) OR public.has_role(auth.uid(),'super_admin'::app_role) OR public.has_role(auth.uid(),'project_manager'::app_role) OR public.has_role(auth.uid(),'site_engineer'::app_role))
  WITH CHECK (public.has_role(auth.uid(),'admin'::app_role) OR public.has_role(auth.uid(),'super_admin'::app_role) OR public.has_role(auth.uid(),'project_manager'::app_role) OR public.has_role(auth.uid(),'site_engineer'::app_role));

CREATE POLICY "r" ON public.drawing_register FOR SELECT TO authenticated USING (true);
CREATE POLICY "w" ON public.drawing_register FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin'::app_role) OR public.has_role(auth.uid(),'super_admin'::app_role) OR public.has_role(auth.uid(),'project_manager'::app_role) OR public.has_role(auth.uid(),'site_engineer'::app_role))
  WITH CHECK (public.has_role(auth.uid(),'admin'::app_role) OR public.has_role(auth.uid(),'super_admin'::app_role) OR public.has_role(auth.uid(),'project_manager'::app_role) OR public.has_role(auth.uid(),'site_engineer'::app_role));

CREATE POLICY "r" ON public.drawing_revisions FOR SELECT TO authenticated USING (true);
CREATE POLICY "w" ON public.drawing_revisions FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin'::app_role) OR public.has_role(auth.uid(),'super_admin'::app_role) OR public.has_role(auth.uid(),'project_manager'::app_role) OR public.has_role(auth.uid(),'site_engineer'::app_role))
  WITH CHECK (public.has_role(auth.uid(),'admin'::app_role) OR public.has_role(auth.uid(),'super_admin'::app_role) OR public.has_role(auth.uid(),'project_manager'::app_role) OR public.has_role(auth.uid(),'site_engineer'::app_role));

CREATE POLICY "r" ON public.bbs_entries FOR SELECT TO authenticated USING (true);
CREATE POLICY "w" ON public.bbs_entries FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin'::app_role) OR public.has_role(auth.uid(),'super_admin'::app_role) OR public.has_role(auth.uid(),'project_manager'::app_role) OR public.has_role(auth.uid(),'site_engineer'::app_role))
  WITH CHECK (public.has_role(auth.uid(),'admin'::app_role) OR public.has_role(auth.uid(),'super_admin'::app_role) OR public.has_role(auth.uid(),'project_manager'::app_role) OR public.has_role(auth.uid(),'site_engineer'::app_role));

CREATE POLICY "r" ON public.material_reconciliation FOR SELECT TO authenticated USING (true);
CREATE POLICY "w" ON public.material_reconciliation FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin'::app_role) OR public.has_role(auth.uid(),'super_admin'::app_role) OR public.has_role(auth.uid(),'project_manager'::app_role) OR public.has_role(auth.uid(),'site_engineer'::app_role) OR public.has_role(auth.uid(),'accounts'::app_role))
  WITH CHECK (public.has_role(auth.uid(),'admin'::app_role) OR public.has_role(auth.uid(),'super_admin'::app_role) OR public.has_role(auth.uid(),'project_manager'::app_role) OR public.has_role(auth.uid(),'site_engineer'::app_role) OR public.has_role(auth.uid(),'accounts'::app_role));

CREATE POLICY "r" ON public.project_handover FOR SELECT TO authenticated USING (true);
CREATE POLICY "w" ON public.project_handover FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin'::app_role) OR public.has_role(auth.uid(),'super_admin'::app_role) OR public.has_role(auth.uid(),'project_manager'::app_role) OR public.has_role(auth.uid(),'site_engineer'::app_role))
  WITH CHECK (public.has_role(auth.uid(),'admin'::app_role) OR public.has_role(auth.uid(),'super_admin'::app_role) OR public.has_role(auth.uid(),'project_manager'::app_role) OR public.has_role(auth.uid(),'site_engineer'::app_role));

CREATE TRIGGER trg_snag_upd BEFORE UPDATE ON public.snag_items FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_drw_upd BEFORE UPDATE ON public.drawing_register FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_handover_upd BEFORE UPDATE ON public.project_handover FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();