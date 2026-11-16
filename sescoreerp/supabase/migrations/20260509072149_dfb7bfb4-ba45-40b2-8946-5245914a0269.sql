
-- ===== Phase 10: HSE & Quality =====

CREATE TYPE public.hse_severity AS ENUM ('low','medium','high','critical');
CREATE TYPE public.hse_incident_type AS ENUM ('injury','near_miss','property_damage','environmental','fire','other');
CREATE TYPE public.hse_incident_status AS ENUM ('open','investigating','closed');
CREATE TYPE public.ptw_type AS ENUM ('hot_work','height','confined_space','electrical','excavation','lifting','general');
CREATE TYPE public.ptw_status AS ENUM ('draft','active','expired','closed','cancelled');
CREATE TYPE public.qa_status AS ENUM ('pass','fail','conditional','pending');
CREATE TYPE public.ncr_status AS ENUM ('open','accepted','rework','closed','rejected');

-- ----- HSE Incidents -----
CREATE TABLE public.hse_incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  incident_no TEXT,
  incident_type public.hse_incident_type NOT NULL DEFAULT 'near_miss',
  severity public.hse_severity NOT NULL DEFAULT 'low',
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  location TEXT,
  description TEXT NOT NULL,
  immediate_action TEXT,
  injured_employee_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  reported_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  status public.hse_incident_status NOT NULL DEFAULT 'open',
  root_cause TEXT,
  closed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON public.hse_incidents(project_id);
CREATE INDEX ON public.hse_incidents(status);

CREATE TABLE public.hse_incident_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES public.hse_incidents(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  owner_employee_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  due_date DATE,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----- Toolbox Talks -----
CREATE TABLE public.hse_toolbox_talks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  talk_date DATE NOT NULL DEFAULT CURRENT_DATE,
  topic TEXT NOT NULL,
  notes TEXT,
  conducted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  attendees JSONB NOT NULL DEFAULT '[]'::jsonb,
  photo_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON public.hse_toolbox_talks(project_id, talk_date DESC);

-- ----- Permits to Work -----
CREATE TABLE public.hse_permits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  permit_no TEXT,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  permit_type public.ptw_type NOT NULL DEFAULT 'general',
  issued_to TEXT,
  location TEXT,
  hazards TEXT,
  controls TEXT,
  valid_from TIMESTAMPTZ NOT NULL,
  valid_to TIMESTAMPTZ NOT NULL,
  status public.ptw_status NOT NULL DEFAULT 'draft',
  issued_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  closed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  closed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON public.hse_permits(project_id, status);

-- ----- QA Templates & Inspections -----
CREATE TABLE public.qa_checklist_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  category TEXT,
  items JSONB NOT NULL DEFAULT '[]'::jsonb, -- [{label,required,type}]
  active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.qa_inspections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  template_id UUID REFERENCES public.qa_checklist_templates(id) ON DELETE SET NULL,
  location TEXT,
  performed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  performed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  results JSONB NOT NULL DEFAULT '[]'::jsonb, -- [{label,status,note}]
  score NUMERIC(5,2),
  status public.qa_status NOT NULL DEFAULT 'pending',
  notes TEXT,
  photos JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON public.qa_inspections(project_id, performed_at DESC);

-- ----- NCRs -----
CREATE TABLE public.qa_ncrs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ncr_no TEXT,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  inspection_id UUID REFERENCES public.qa_inspections(id) ON DELETE SET NULL,
  raised_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  raised_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  severity public.hse_severity NOT NULL DEFAULT 'medium',
  description TEXT NOT NULL,
  root_cause TEXT,
  corrective_action TEXT,
  target_close_date DATE,
  closed_at TIMESTAMPTZ,
  status public.ncr_status NOT NULL DEFAULT 'open',
  assigned_to UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON public.qa_ncrs(project_id, status);

-- ===== updated_at triggers =====
CREATE TRIGGER trg_hse_incidents_updated BEFORE UPDATE ON public.hse_incidents FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_hse_permits_updated BEFORE UPDATE ON public.hse_permits FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_qa_templates_updated BEFORE UPDATE ON public.qa_checklist_templates FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_qa_ncrs_updated BEFORE UPDATE ON public.qa_ncrs FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ===== Notification triggers =====
CREATE OR REPLACE FUNCTION public.notify_hse_incident_new()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  IF NEW.severity IN ('high','critical') THEN
    PERFORM public.notify_role('project_manager'::app_role, 'hse.incident',
      'HSE incident: ' || NEW.severity::text, LEFT(NEW.description,200),
      '/hse/incidents', 'hse_incidents', NEW.id::text);
    PERFORM public.notify_role('hr'::app_role, 'hse.incident',
      'HSE incident: ' || NEW.severity::text, LEFT(NEW.description,200),
      '/hse/incidents', 'hse_incidents', NEW.id::text);
  END IF;
  RETURN NEW;
END;$fn$;
CREATE TRIGGER trg_notify_hse_incident AFTER INSERT ON public.hse_incidents
  FOR EACH ROW EXECUTE FUNCTION public.notify_hse_incident_new();

CREATE OR REPLACE FUNCTION public.notify_ncr_new()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  PERFORM public.notify_role('project_manager'::app_role, 'qa.ncr',
    'New NCR raised', LEFT(NEW.description,200),
    '/quality/ncrs', 'qa_ncrs', NEW.id::text);
  RETURN NEW;
END;$fn$;
CREATE TRIGGER trg_notify_ncr AFTER INSERT ON public.qa_ncrs
  FOR EACH ROW EXECUTE FUNCTION public.notify_ncr_new();

-- ===== RLS =====
ALTER TABLE public.hse_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hse_incident_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hse_toolbox_talks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hse_permits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qa_checklist_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qa_inspections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qa_ncrs ENABLE ROW LEVEL SECURITY;

-- All authenticated users can view HSE/QA records
CREATE POLICY "view hse_incidents" ON public.hse_incidents FOR SELECT TO authenticated USING (true);
CREATE POLICY "view hse_incident_actions" ON public.hse_incident_actions FOR SELECT TO authenticated USING (true);
CREATE POLICY "view hse_toolbox_talks" ON public.hse_toolbox_talks FOR SELECT TO authenticated USING (true);
CREATE POLICY "view hse_permits" ON public.hse_permits FOR SELECT TO authenticated USING (true);
CREATE POLICY "view qa_checklist_templates" ON public.qa_checklist_templates FOR SELECT TO authenticated USING (true);
CREATE POLICY "view qa_inspections" ON public.qa_inspections FOR SELECT TO authenticated USING (true);
CREATE POLICY "view qa_ncrs" ON public.qa_ncrs FOR SELECT TO authenticated USING (true);

-- Write policies: relevant roles
CREATE POLICY "write hse_incidents" ON public.hse_incidents FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','site_engineer','hr']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','site_engineer','hr']::app_role[]));

CREATE POLICY "write hse_incident_actions" ON public.hse_incident_actions FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','site_engineer','hr']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','site_engineer','hr']::app_role[]));

CREATE POLICY "write hse_toolbox_talks" ON public.hse_toolbox_talks FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','site_engineer']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','site_engineer']::app_role[]));

CREATE POLICY "write hse_permits" ON public.hse_permits FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','site_engineer']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','site_engineer']::app_role[]));

CREATE POLICY "write qa_checklist_templates" ON public.qa_checklist_templates FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager']::app_role[]));

CREATE POLICY "write qa_inspections" ON public.qa_inspections FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','site_engineer']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','site_engineer']::app_role[]));

CREATE POLICY "write qa_ncrs" ON public.qa_ncrs FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','site_engineer']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','site_engineer']::app_role[]));
