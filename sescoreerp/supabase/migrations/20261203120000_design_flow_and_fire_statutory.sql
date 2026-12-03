-- Design Flow Chart Inclusion in ERP (Stages A-R: Tender Design Input ->
-- Preliminary & Detailed Fire Engineering -> Gujarat FSPA & FSCA Loops ->
-- Shop Drawings & 5-Discipline Coordination -> As-Built & Handover)

-- 1. Master Design Flow per Tender or Project
CREATE TABLE IF NOT EXISTS public.design_flows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  tender_id uuid REFERENCES public.tenders(id) ON DELETE SET NULL,
  project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE,
  flow_name text NOT NULL,
  current_stage text NOT NULL DEFAULT 'A'
    CHECK (current_stage IN ('A','B','C','D','E','F','G','H','I','K','L','M','N','O','P','Q','R')),
  overall_status text NOT NULL DEFAULT 'in_progress'
    CHECK (overall_status IN ('in_progress','awaiting_fspa','fspa_approved','awaiting_fsca','fsca_approved','completed')),
  building_name text,
  occupancy_class text,
  building_height_m numeric,
  built_up_area_sqm numeric,
  floors_above_ground integer,
  basements integer DEFAULT 0,
  applicable_regulation text DEFAULT 'Gujarat Fire Prevention & Life Safety Measures Act / GDCR / NBC Part IV',
  fire_requirements jsonb NOT NULL DEFAULT '{}'::jsonb,
  tender_inputs jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS design_flows_project_uidx
  ON public.design_flows (project_id)
  WHERE project_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS design_flows_tender_uidx
  ON public.design_flows (tender_id)
  WHERE tender_id IS NOT NULL AND project_id IS NULL;

CREATE INDEX IF NOT EXISTS design_flows_company_idx ON public.design_flows (company_id);

-- 2. Stage-by-stage Tracker (17 rows: A..R excluding J)
CREATE TABLE IF NOT EXISTS public.design_flow_stages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  design_flow_id uuid NOT NULL REFERENCES public.design_flows(id) ON DELETE CASCADE,
  stage_code text NOT NULL
    CHECK (stage_code IN ('A','B','C','D','E','F','G','H','I','K','L','M','N','O','P','Q','R')),
  sort_order integer NOT NULL,
  phase text NOT NULL
    CHECK (phase IN ('tender_input','engineering','fspa','execution','fsca','closeout')),
  title text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','in_progress','submitted','observations','approved','completed','na')),
  assigned_to uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  target_date date,
  completed_at timestamptz,
  completed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  attachments text[] NOT NULL DEFAULT '{}'::text[],
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (design_flow_id, stage_code)
);

CREATE INDEX IF NOT EXISTS design_flow_stages_flow_idx ON public.design_flow_stages (design_flow_id, sort_order);

-- 3. Preliminary & Detailed Engineering Subsystem Matrix (Stages C & D)
CREATE TABLE IF NOT EXISTS public.design_engineering_calcs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  design_flow_id uuid NOT NULL REFERENCES public.design_flows(id) ON DELETE CASCADE,
  subsystem text NOT NULL
    CHECK (subsystem IN ('hydrant','sprinkler','fire_alarm','pump_room','fire_tank','smoke_management','other')),
  is_applicable boolean NOT NULL DEFAULT true,
  prelim_scope text,
  prelim_status text NOT NULL DEFAULT 'pending'
    CHECK (prelim_status IN ('pending','drafted','reviewed','approved','na')),
  design_standard text,
  flow_lpm numeric,
  pump_head_m numeric,
  residual_pressure_bar numeric,
  tank_capacity_kl numeric,
  main_pump_spec text,
  jockey_pump_spec text,
  diesel_standby_spec text,
  pipe_sizing_summary text,
  equipment_sizing_notes text,
  calc_sheet_paths text[] NOT NULL DEFAULT '{}'::text[],
  verified_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (design_flow_id, subsystem)
);

CREATE INDEX IF NOT EXISTS design_engineering_calcs_flow_idx ON public.design_engineering_calcs (design_flow_id);

-- 4. Statutory Fire Applications: FSPA (F-I) & FSCA (M-Q)
CREATE TABLE IF NOT EXISTS public.statutory_fire_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  design_flow_id uuid NOT NULL REFERENCES public.design_flows(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE,
  app_type text NOT NULL CHECK (app_type IN ('FSPA','FSCA')),
  cycle_no integer NOT NULL DEFAULT 1,
  authority_name text,
  portal_ref_no text,
  application_no text,
  applied_date date,
  inspection_date date,
  inspecting_officer text,
  inspection_notes text,
  submission_date date,
  checklist jsonb NOT NULL DEFAULT '[]'::jsonb,
  doc_paths text[] NOT NULL DEFAULT '{}'::text[],
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','applied','under_scrutiny','inspection_scheduled','observations_raised','resubmitted','approved','rejected')),
  approval_no text,
  approved_date date,
  valid_until date,
  certificate_path text,
  remarks text,
  created_by uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS statutory_fire_apps_flow_idx ON public.statutory_fire_applications (design_flow_id, app_type, cycle_no);

-- 5. Observations & Drawing Revision / Compliance Resolution Loop (Stages H & P)
CREATE TABLE IF NOT EXISTS public.statutory_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  design_flow_id uuid NOT NULL REFERENCES public.design_flows(id) ON DELETE CASCADE,
  application_id uuid REFERENCES public.statutory_fire_applications(id) ON DELETE CASCADE,
  stage_code text NOT NULL CHECK (stage_code IN ('H','P')),
  obs_no text,
  category text,
  description text NOT NULL,
  raised_date date DEFAULT CURRENT_DATE,
  drawing_id uuid REFERENCES public.drawing_register(id) ON DELETE SET NULL,
  revision_ref text,
  resolution_notes text,
  evidence_paths text[] NOT NULL DEFAULT '{}'::text[],
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open','in_progress','resolved','verified')),
  assigned_to uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  resolved_at timestamptz,
  resolved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS statutory_observations_flow_idx ON public.statutory_observations (design_flow_id, stage_code, status);

-- 6. 5-Discipline Coordination & Approval Matrix (Stage L)
CREATE TABLE IF NOT EXISTS public.drawing_coordinations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  design_flow_id uuid NOT NULL REFERENCES public.design_flows(id) ON DELETE CASCADE,
  drawing_id uuid REFERENCES public.drawing_register(id) ON DELETE SET NULL,
  discipline text NOT NULL CHECK (discipline IN ('Architect','Structure','HVAC','Electrical','Plumbing')),
  package_name text,
  reviewer_name text,
  reviewer_org text,
  submitted_date date,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','under_review','comments','approved','approved_with_comments')),
  comments text,
  rfi_id uuid REFERENCES public.rfis(id) ON DELETE SET NULL,
  attachment_paths text[] NOT NULL DEFAULT '{}'::text[],
  approved_at timestamptz,
  approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS drawing_coordinations_flow_idx ON public.drawing_coordinations (design_flow_id, discipline);

-- 7. Extend drawing_register to tag Design Flow stage category
ALTER TABLE public.drawing_register
  ADD COLUMN IF NOT EXISTS stage_category text NOT NULL DEFAULT 'for_construction',
  ADD COLUMN IF NOT EXISTS design_flow_id uuid REFERENCES public.design_flows(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_drawing_design_flow ON public.drawing_register (design_flow_id);

-- 8. Triggers for company_id and updated_at + RLS
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'design_flows',
    'design_flow_stages',
    'design_engineering_calcs',
    'statutory_fire_applications',
    'statutory_observations',
    'drawing_coordinations'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS set_company_id_%1$s ON public.%1$s', t);
    EXECUTE format('CREATE TRIGGER set_company_id_%1$s BEFORE INSERT ON public.%1$s FOR EACH ROW EXECUTE FUNCTION public.set_company_id_default()', t);

    EXECUTE format('DROP TRIGGER IF EXISTS trg_%1$s_updated_at ON public.%1$s', t);
    EXECUTE format('CREATE TRIGGER trg_%1$s_updated_at BEFORE UPDATE ON public.%1$s FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()', t);

    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%1$s TO authenticated', t);
    EXECUTE format('GRANT ALL ON public.%1$s TO service_role', t);
    EXECUTE format('ALTER TABLE public.%1$s ENABLE ROW LEVEL SECURITY', t);

    EXECUTE format('DROP POLICY IF EXISTS %1$s_company_read ON public.%1$s', t);
    EXECUTE format(
      'CREATE POLICY %1$s_company_read ON public.%1$s FOR SELECT TO authenticated USING (public.is_super_admin(auth.uid()) OR company_id = public.current_company_id())',
      t
    );

    EXECUTE format('DROP POLICY IF EXISTS %1$s_engineering_write ON public.%1$s', t);
    EXECUTE format(
      'CREATE POLICY %1$s_engineering_write ON public.%1$s FOR ALL TO authenticated USING ((public.is_admin(auth.uid()) OR public.has_role(auth.uid(), ''director'') OR public.has_role(auth.uid(), ''tender_manager'') OR public.has_role(auth.uid(), ''project_manager'') OR public.has_role(auth.uid(), ''site_engineer'')) AND (public.is_super_admin(auth.uid()) OR company_id = public.current_company_id())) WITH CHECK ((public.is_admin(auth.uid()) OR public.has_role(auth.uid(), ''director'') OR public.has_role(auth.uid(), ''tender_manager'') OR public.has_role(auth.uid(), ''project_manager'') OR public.has_role(auth.uid(), ''site_engineer'')) AND (public.is_super_admin(auth.uid()) OR company_id = public.current_company_id()))',
      t
    );
  END LOOP;
END $$;
