
-- ===========================================================
-- Phase 6 — HRMS Expansion
-- ===========================================================

-- Helper enum types
DO $$ BEGIN
  CREATE TYPE public.recruitment_stage AS ENUM ('applied','screening','interview','offer','hired','rejected','withdrawn');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.lifecycle_kind AS ENUM ('onboarding','offboarding');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.lifecycle_task_status AS ENUM ('pending','in_progress','done','skipped');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.asset_status AS ENUM ('available','issued','maintenance','retired','lost');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.learning_status AS ENUM ('enrolled','in_progress','completed','expired','dropped');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============== Recruitment / ATS =====================

CREATE TABLE IF NOT EXISTS public.recruitment_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  department text,
  location text,
  headcount int NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'open',
  job_description text,
  opens_at date,
  closes_at date,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_recruitment_jobs_status ON public.recruitment_jobs(status);

CREATE TABLE IF NOT EXISTS public.recruitment_candidates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  email text,
  phone text,
  source text,
  resume_url text,
  current_employer text,
  expected_ctc numeric(12,2),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_candidates_email ON public.recruitment_candidates(lower(email)) WHERE email IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.recruitment_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES public.recruitment_jobs(id) ON DELETE CASCADE,
  candidate_id uuid NOT NULL REFERENCES public.recruitment_candidates(id) ON DELETE CASCADE,
  stage public.recruitment_stage NOT NULL DEFAULT 'applied',
  rating smallint CHECK (rating BETWEEN 1 AND 5),
  notes text,
  applied_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(job_id, candidate_id)
);
CREATE INDEX IF NOT EXISTS idx_apps_stage ON public.recruitment_applications(stage);

CREATE TABLE IF NOT EXISTS public.recruitment_interviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES public.recruitment_applications(id) ON DELETE CASCADE,
  scheduled_at timestamptz NOT NULL,
  mode text NOT NULL DEFAULT 'in_person',
  panel text,
  feedback text,
  recommendation text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============== Employee Lifecycle =====================

CREATE TABLE IF NOT EXISTS public.lifecycle_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind public.lifecycle_kind NOT NULL,
  name text NOT NULL,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.lifecycle_checklists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  template_id uuid REFERENCES public.lifecycle_templates(id) ON DELETE SET NULL,
  kind public.lifecycle_kind NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  notes text
);
CREATE INDEX IF NOT EXISTS idx_lifecycle_emp ON public.lifecycle_checklists(employee_id);

CREATE TABLE IF NOT EXISTS public.lifecycle_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  checklist_id uuid NOT NULL REFERENCES public.lifecycle_checklists(id) ON DELETE CASCADE,
  title text NOT NULL,
  owner_role text,
  owner_user uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  due_date date,
  status public.lifecycle_task_status NOT NULL DEFAULT 'pending',
  completed_at timestamptz,
  completed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============== Skills =====================

CREATE TABLE IF NOT EXISTS public.skills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  category text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.employee_skills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  skill_id uuid NOT NULL REFERENCES public.skills(id) ON DELETE CASCADE,
  level smallint NOT NULL CHECK (level BETWEEN 1 AND 5),
  certified boolean NOT NULL DEFAULT false,
  last_assessed_at date,
  notes text,
  UNIQUE(employee_id, skill_id)
);

-- ============== Assets =====================

CREATE TABLE IF NOT EXISTS public.assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_code text NOT NULL UNIQUE,
  kind text NOT NULL,
  name text NOT NULL,
  serial_no text,
  purchase_date date,
  purchase_cost numeric(12,2),
  status public.asset_status NOT NULL DEFAULT 'available',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_assets_status ON public.assets(status);

CREATE TABLE IF NOT EXISTS public.asset_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id uuid NOT NULL REFERENCES public.assets(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  issued_at timestamptz NOT NULL DEFAULT now(),
  returned_at timestamptz,
  condition_out text,
  condition_in text,
  issued_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  returned_to uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  notes text
);
CREATE INDEX IF NOT EXISTS idx_asset_assign_emp ON public.asset_assignments(employee_id);
CREATE INDEX IF NOT EXISTS idx_asset_assign_open ON public.asset_assignments(asset_id) WHERE returned_at IS NULL;

-- Trigger to keep asset.status in sync
CREATE OR REPLACE FUNCTION public.tg_asset_status_sync()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (TG_OP = 'INSERT' AND NEW.returned_at IS NULL) THEN
    UPDATE public.assets SET status = 'issued', updated_at = now() WHERE id = NEW.asset_id;
  ELSIF (TG_OP = 'UPDATE' AND OLD.returned_at IS NULL AND NEW.returned_at IS NOT NULL) THEN
    UPDATE public.assets SET status = 'available', updated_at = now() WHERE id = NEW.asset_id;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS asset_status_sync ON public.asset_assignments;
CREATE TRIGGER asset_status_sync
  AFTER INSERT OR UPDATE ON public.asset_assignments
  FOR EACH ROW EXECUTE FUNCTION public.tg_asset_status_sync();

-- ============== Learning =====================

CREATE TABLE IF NOT EXISTS public.learning_courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  provider text,
  hours numeric(6,2),
  mandatory_for_roles text[],
  description text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.learning_enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.learning_courses(id) ON DELETE CASCADE,
  status public.learning_status NOT NULL DEFAULT 'enrolled',
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  certificate_url text,
  score numeric(5,2),
  UNIQUE(employee_id, course_id)
);

-- ============== updated_at triggers =====================
DO $$ DECLARE t text; BEGIN
  FOR t IN SELECT unnest(ARRAY[
    'recruitment_jobs','recruitment_candidates','recruitment_applications',
    'lifecycle_templates','assets'
  ]) LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS set_updated_at ON public.%I', t);
    EXECUTE format('CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()', t);
  END LOOP;
END $$;

-- ============== RLS =====================
DO $$ DECLARE t text; BEGIN
  FOR t IN SELECT unnest(ARRAY[
    'recruitment_jobs','recruitment_candidates','recruitment_applications','recruitment_interviews',
    'lifecycle_templates','lifecycle_checklists','lifecycle_tasks',
    'skills','employee_skills',
    'assets','asset_assignments',
    'learning_courses','learning_enrollments'
  ]) LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;

-- Recruitment: HR + admin only
CREATE POLICY recr_jobs_rw ON public.recruitment_jobs FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr']::app_role[]));

CREATE POLICY recr_cand_rw ON public.recruitment_candidates FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr']::app_role[]));

CREATE POLICY recr_app_rw ON public.recruitment_applications FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr']::app_role[]));

CREATE POLICY recr_int_rw ON public.recruitment_interviews FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr']::app_role[]));

-- Lifecycle: HR/admin write. Employees can read their own checklists/tasks.
CREATE POLICY lc_tpl_rw ON public.lifecycle_templates FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr']::app_role[]));

CREATE POLICY lc_chk_priv ON public.lifecycle_checklists FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr']::app_role[]));

CREATE POLICY lc_chk_self ON public.lifecycle_checklists FOR SELECT TO authenticated
  USING (employee_id IN (SELECT id FROM public.employees WHERE user_id = auth.uid()));

CREATE POLICY lc_tasks_priv ON public.lifecycle_tasks FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr']::app_role[]));

CREATE POLICY lc_tasks_self ON public.lifecycle_tasks FOR SELECT TO authenticated
  USING (checklist_id IN (
    SELECT c.id FROM public.lifecycle_checklists c
    JOIN public.employees e ON e.id = c.employee_id
    WHERE e.user_id = auth.uid()
  ));

-- Skills: master list readable by all authed; per-emp scoped
CREATE POLICY skills_read_all ON public.skills FOR SELECT TO authenticated USING (true);
CREATE POLICY skills_write_priv ON public.skills FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr']::app_role[]));

CREATE POLICY emp_skills_priv ON public.employee_skills FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr']::app_role[]));

CREATE POLICY emp_skills_self ON public.employee_skills FOR SELECT TO authenticated
  USING (employee_id IN (SELECT id FROM public.employees WHERE user_id = auth.uid()));

CREATE POLICY emp_skills_manager ON public.employee_skills FOR SELECT TO authenticated
  USING (employee_id IN (
    SELECT id FROM public.employees
    WHERE reporting_manager_id IN (SELECT id FROM public.employees WHERE user_id = auth.uid())
  ));

-- Assets: HR/admin write. Employees see assets currently issued to them.
CREATE POLICY assets_read_priv ON public.assets FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr']::app_role[]));
CREATE POLICY assets_write_priv ON public.assets FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr']::app_role[]));

CREATE POLICY asset_assign_priv ON public.asset_assignments FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr']::app_role[]));

CREATE POLICY asset_assign_self ON public.asset_assignments FOR SELECT TO authenticated
  USING (employee_id IN (SELECT id FROM public.employees WHERE user_id = auth.uid()));

-- Learning: HR/admin write courses. Employees see all courses + own enrollments.
CREATE POLICY courses_read_all ON public.learning_courses FOR SELECT TO authenticated USING (active = true);
CREATE POLICY courses_write_priv ON public.learning_courses FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr']::app_role[]));

CREATE POLICY enrol_priv ON public.learning_enrollments FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr']::app_role[]));

CREATE POLICY enrol_self ON public.learning_enrollments FOR SELECT TO authenticated
  USING (employee_id IN (SELECT id FROM public.employees WHERE user_id = auth.uid()));
