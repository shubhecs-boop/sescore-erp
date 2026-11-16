
-- =========================================================
-- Phase 2: Tender workflow templates + SLA
-- =========================================================
CREATE TABLE IF NOT EXISTS public.tender_workflow_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid,
  name text NOT NULL,
  tender_type text,
  is_default boolean NOT NULL DEFAULT false,
  description text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.tender_workflow_templates TO authenticated;
GRANT ALL ON public.tender_workflow_templates TO service_role;
ALTER TABLE public.tender_workflow_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "wf_templates_select_company" ON public.tender_workflow_templates
  FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin')
    OR company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
  );

CREATE POLICY "wf_templates_write_privileged" ON public.tender_workflow_templates
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin')
    OR public.has_role(auth.uid(), 'director')
    OR public.has_role(auth.uid(), 'tender_manager')
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'super_admin')
    OR public.has_role(auth.uid(), 'director')
    OR public.has_role(auth.uid(), 'tender_manager')
  );

CREATE TABLE IF NOT EXISTS public.tender_workflow_template_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid NOT NULL REFERENCES public.tender_workflow_templates(id) ON DELETE CASCADE,
  seq int NOT NULL,
  name text NOT NULL,
  role text,
  sla_hours int NOT NULL DEFAULT 24,
  requires_approval boolean NOT NULL DEFAULT false,
  approver_role text,
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_wf_template_steps_template ON public.tender_workflow_template_steps(template_id, seq);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.tender_workflow_template_steps TO authenticated;
GRANT ALL ON public.tender_workflow_template_steps TO service_role;
ALTER TABLE public.tender_workflow_template_steps ENABLE ROW LEVEL SECURITY;

CREATE POLICY "wf_template_steps_select" ON public.tender_workflow_template_steps
  FOR SELECT TO authenticated
  USING (
    template_id IN (SELECT id FROM public.tender_workflow_templates)
  );

CREATE POLICY "wf_template_steps_write_privileged" ON public.tender_workflow_template_steps
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin')
    OR public.has_role(auth.uid(), 'director')
    OR public.has_role(auth.uid(), 'tender_manager')
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'super_admin')
    OR public.has_role(auth.uid(), 'director')
    OR public.has_role(auth.uid(), 'tender_manager')
  );

-- Extend existing tender_bid_workflow_steps
ALTER TABLE public.tender_bid_workflow_steps
  ADD COLUMN IF NOT EXISTS template_step_id uuid REFERENCES public.tender_workflow_template_steps(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS sla_due_at timestamptz,
  ADD COLUMN IF NOT EXISTS sla_breached_at timestamptz,
  ADD COLUMN IF NOT EXISTS approval_request_id uuid,
  ADD COLUMN IF NOT EXISTS assignee_role text,
  ADD COLUMN IF NOT EXISTS requires_approval boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_bid_steps_sla_due ON public.tender_bid_workflow_steps(sla_due_at)
  WHERE completed_at IS NULL;

-- =========================================================
-- Phase 3: BOQ costing extension
-- =========================================================
ALTER TABLE public.boq_items
  ADD COLUMN IF NOT EXISTS material_cost numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS labour_cost numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS equipment_cost numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS subcontract_cost numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS overhead_pct numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS margin_pct numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS hsn_sac text;

-- =========================================================
-- Phase 5: Announcements
-- =========================================================
CREATE TABLE IF NOT EXISTS public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid,
  title text NOT NULL,
  body text NOT NULL,
  severity text NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'success', 'warning', 'critical')),
  audience_roles text[] NOT NULL DEFAULT '{}',
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  send_email boolean NOT NULL DEFAULT false,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_announcements_active ON public.announcements(is_active, starts_at, ends_at);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.announcements TO authenticated;
GRANT ALL ON public.announcements TO service_role;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "announcements_select_company" ON public.announcements
  FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin')
    OR company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
  );

CREATE POLICY "announcements_write_privileged" ON public.announcements
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin')
    OR public.has_role(auth.uid(), 'director')
    OR public.has_role(auth.uid(), 'hr')
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'super_admin')
    OR public.has_role(auth.uid(), 'director')
    OR public.has_role(auth.uid(), 'hr')
  );

-- updated_at trigger for new tables
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

DROP TRIGGER IF EXISTS trg_wf_templates_updated ON public.tender_workflow_templates;
CREATE TRIGGER trg_wf_templates_updated BEFORE UPDATE ON public.tender_workflow_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_announcements_updated ON public.announcements;
CREATE TRIGGER trg_announcements_updated BEFORE UPDATE ON public.announcements
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
