
-- ============ Security fix 1: boq_comparisons (scope via boqs.company_id) ============
DROP POLICY IF EXISTS bc_read_all ON public.boq_comparisons;
DROP POLICY IF EXISTS bc_company_read ON public.boq_comparisons;
CREATE POLICY bc_company_read ON public.boq_comparisons
  FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(),'super_admin') OR public.has_role(auth.uid(),'admin')
    OR EXISTS (
      SELECT 1 FROM public.boqs b
      JOIN public.profiles p ON p.id = auth.uid()
      WHERE b.id = boq_comparisons.boq_id AND b.company_id = p.company_id
    )
  );

-- ============ Security fix 2: cost_sheets (scope via boqs.company_id) ============
DROP POLICY IF EXISTS cs_r ON public.cost_sheets;
DROP POLICY IF EXISTS cs_company_read ON public.cost_sheets;
CREATE POLICY cs_company_read ON public.cost_sheets
  FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(),'super_admin') OR public.has_role(auth.uid(),'admin')
    OR EXISTS (
      SELECT 1 FROM public.boqs b
      JOIN public.profiles p ON p.id = auth.uid()
      WHERE b.id = cost_sheets.boq_id AND b.company_id = p.company_id
    )
  );

-- ============ Security fix 3: documents (add company_id + scope) ============
ALTER TABLE public.documents ADD COLUMN IF NOT EXISTS company_id uuid;
-- Backfill from uploader's profile
UPDATE public.documents d
SET company_id = p.company_id
FROM public.profiles p
WHERE d.uploaded_by = p.id AND d.company_id IS NULL;

-- Auto-set company_id on insert from the uploader
CREATE OR REPLACE FUNCTION public.documents_set_company_id()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.company_id IS NULL THEN
    SELECT company_id INTO NEW.company_id FROM public.profiles
    WHERE id = COALESCE(NEW.uploaded_by, auth.uid());
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_documents_set_company ON public.documents;
CREATE TRIGGER trg_documents_set_company BEFORE INSERT ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.documents_set_company_id();

DROP POLICY IF EXISTS documents_read_all ON public.documents;
DROP POLICY IF EXISTS documents_company_read ON public.documents;
CREATE POLICY documents_company_read ON public.documents
  FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(),'super_admin') OR public.has_role(auth.uid(),'admin')
    OR uploaded_by = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.company_id = documents.company_id
    )
  );

-- ============ Compliance Calendar ============
CREATE TABLE IF NOT EXISTS public.compliance_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  category text NOT NULL,                  -- GST | TDS | PF | ESI | PT | ROC | OTHER
  title text NOT NULL,
  description text,
  due_date date NOT NULL,
  period text,                              -- e.g. "May-2026", "Q1-FY26"
  status text NOT NULL DEFAULT 'pending',   -- pending | in_progress | filed | overdue | waived
  assigned_to uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reference_no text,                        -- ARN / challan / receipt number once filed
  filed_at timestamptz,
  filed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  amount numeric,
  recurrence text,                          -- monthly | quarterly | yearly | one_off
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_compliance_events_company_due ON public.compliance_events(company_id, due_date);
CREATE INDEX IF NOT EXISTS idx_compliance_events_status ON public.compliance_events(status);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.compliance_events TO authenticated;
GRANT ALL ON public.compliance_events TO service_role;
ALTER TABLE public.compliance_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY compliance_company_read ON public.compliance_events
  FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(),'super_admin') OR public.has_role(auth.uid(),'admin')
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.company_id = compliance_events.company_id)
  );
CREATE POLICY compliance_write ON public.compliance_events
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(),'super_admin') OR public.has_role(auth.uid(),'admin')
    OR public.has_role(auth.uid(),'accounts') OR public.has_role(auth.uid(),'hr')
  )
  WITH CHECK (
    public.has_role(auth.uid(),'super_admin') OR public.has_role(auth.uid(),'admin')
    OR public.has_role(auth.uid(),'accounts') OR public.has_role(auth.uid(),'hr')
  );

CREATE OR REPLACE FUNCTION public.compliance_events_touch()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  IF NEW.status = 'pending' AND NEW.due_date < CURRENT_DATE THEN
    NEW.status = 'overdue';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_compliance_events_touch ON public.compliance_events;
CREATE TRIGGER trg_compliance_events_touch BEFORE INSERT OR UPDATE ON public.compliance_events
  FOR EACH ROW EXECUTE FUNCTION public.compliance_events_touch();
