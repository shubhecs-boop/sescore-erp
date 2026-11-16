
-- 1. equipment_cost_rates
CREATE TABLE public.equipment_cost_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  equipment_id uuid NOT NULL REFERENCES public.equipment(id) ON DELETE CASCADE,
  effective_from date NOT NULL DEFAULT CURRENT_DATE,
  fuel_per_hour numeric(12,2) NOT NULL DEFAULT 0,
  maintenance_per_hour numeric(12,2) NOT NULL DEFAULT 0,
  operator_per_hour numeric(12,2) NOT NULL DEFAULT 0,
  depreciation_per_hour numeric(12,2) NOT NULL DEFAULT 0,
  overhead_per_hour numeric(12,2) NOT NULL DEFAULT 0,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_ecr_equipment ON public.equipment_cost_rates(equipment_id, effective_from DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.equipment_cost_rates TO authenticated;
GRANT ALL ON public.equipment_cost_rates TO service_role;
ALTER TABLE public.equipment_cost_rates ENABLE ROW LEVEL SECURITY;
CREATE POLICY ecr_read ON public.equipment_cost_rates FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.equipment e WHERE e.id = equipment_cost_rates.equipment_id AND e.company_id = public.current_company_id())
);
CREATE POLICY ecr_write ON public.equipment_cost_rates FOR ALL TO authenticated
USING (
  public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','accounts','store_keeper']::public.app_role[])
  AND EXISTS (SELECT 1 FROM public.equipment e WHERE e.id = equipment_cost_rates.equipment_id AND (public.is_global_viewer() OR e.company_id = public.current_company_id()))
)
WITH CHECK (
  public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','accounts','store_keeper']::public.app_role[])
);
CREATE TRIGGER ecr_touch BEFORE UPDATE ON public.equipment_cost_rates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. project_evm_snapshots
CREATE TABLE public.project_evm_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  snapshot_date date NOT NULL DEFAULT CURRENT_DATE,
  bac numeric(16,2) NOT NULL DEFAULT 0,    -- budget at completion
  pv numeric(16,2) NOT NULL DEFAULT 0,     -- planned value
  ev numeric(16,2) NOT NULL DEFAULT 0,     -- earned value
  ac numeric(16,2) NOT NULL DEFAULT 0,     -- actual cost
  cpi numeric(8,4) GENERATED ALWAYS AS (CASE WHEN ac > 0 THEN ev / ac ELSE NULL END) STORED,
  spi numeric(8,4) GENERATED ALWAYS AS (CASE WHEN pv > 0 THEN ev / pv ELSE NULL END) STORED,
  eac numeric(16,2) GENERATED ALWAYS AS (CASE WHEN ev > 0 THEN bac * ac / ev ELSE bac END) STORED,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_evm_project_date ON public.project_evm_snapshots(project_id, snapshot_date DESC);
GRANT SELECT, INSERT, DELETE ON public.project_evm_snapshots TO authenticated;
GRANT ALL ON public.project_evm_snapshots TO service_role;
ALTER TABLE public.project_evm_snapshots ENABLE ROW LEVEL SECURITY;
CREATE POLICY evm_read ON public.project_evm_snapshots FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_evm_snapshots.project_id AND p.company_id = public.current_company_id())
);
CREATE POLICY evm_write ON public.project_evm_snapshots FOR INSERT TO authenticated
WITH CHECK (
  public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','accounts']::public.app_role[])
  AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_evm_snapshots.project_id AND (public.is_global_viewer() OR p.company_id = public.current_company_id()))
);
CREATE POLICY evm_delete ON public.project_evm_snapshots FOR DELETE TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin']::public.app_role[]));

-- 3. project_schedule_imports
CREATE TABLE public.project_schedule_imports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  source_type text NOT NULL CHECK (source_type IN ('xer','mpp','csv')),
  source_filename text,
  task_count integer NOT NULL DEFAULT 0,
  milestone_count integer NOT NULL DEFAULT 0,
  imported_by uuid,
  imported_at timestamptz NOT NULL DEFAULT now(),
  notes text
);
CREATE INDEX idx_psi_project ON public.project_schedule_imports(project_id, imported_at DESC);
GRANT SELECT, INSERT ON public.project_schedule_imports TO authenticated;
GRANT ALL ON public.project_schedule_imports TO service_role;
ALTER TABLE public.project_schedule_imports ENABLE ROW LEVEL SECURITY;
CREATE POLICY psi_read ON public.project_schedule_imports FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_schedule_imports.project_id AND p.company_id = public.current_company_id())
);
CREATE POLICY psi_write ON public.project_schedule_imports FOR INSERT TO authenticated
WITH CHECK (
  public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager']::public.app_role[])
  AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_schedule_imports.project_id AND (public.is_global_viewer() OR p.company_id = public.current_company_id()))
);
