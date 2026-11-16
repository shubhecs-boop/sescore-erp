-- 1. Tender template enrichment
ALTER TABLE public.tender_workflow_templates
  ADD COLUMN IF NOT EXISTS category text,
  ADD COLUMN IF NOT EXISTS bid_form_schema jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS costing_template jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

ALTER TABLE public.tender_workflow_template_steps
  ADD COLUMN IF NOT EXISTS escalate_after_hours integer,
  ADD COLUMN IF NOT EXISTS escalate_to_role text;

ALTER TABLE public.tenders
  ADD COLUMN IF NOT EXISTS template_id uuid REFERENCES public.tender_workflow_templates(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS bid_form_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS costing_data jsonb NOT NULL DEFAULT '[]'::jsonb;

-- 2. Industry presets
CREATE TABLE IF NOT EXISTS public.industry_presets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  description text,
  enabled_modules text[] NOT NULL DEFAULT '{}',
  tender_categories text[] NOT NULL DEFAULT '{}',
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.industry_presets TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.industry_presets TO authenticated;
GRANT ALL ON public.industry_presets TO service_role;
ALTER TABLE public.industry_presets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS industry_presets_read ON public.industry_presets;
CREATE POLICY industry_presets_read ON public.industry_presets FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS industry_presets_admin ON public.industry_presets;
CREATE POLICY industry_presets_admin ON public.industry_presets FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
DROP TRIGGER IF EXISTS trg_industry_presets_touch ON public.industry_presets;
CREATE TRIGGER trg_industry_presets_touch BEFORE UPDATE ON public.industry_presets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS industry_code text,
  ADD COLUMN IF NOT EXISTS enabled_modules text[],
  ADD COLUMN IF NOT EXISTS setup_completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS setup_step integer NOT NULL DEFAULT 0;

INSERT INTO public.industry_presets (code, name, description, enabled_modules, tender_categories, sort_order) VALUES
 ('construction','Construction & Infrastructure','Civil, EPC and infrastructure contractors bidding public works.',
   ARRAY['tenders','boq','procurement','inventory','projects','subcontractors','equipment','hse','quality','finance','hrms','crm','dms','analytics'],
   ARRAY['Civil Works','Roads & Bridges','Water & Sanitation','Building Works'],10),
 ('it_services','IT & Software Services','Software, SaaS and system-integration bidders.',
   ARRAY['tenders','procurement','projects','crm','finance','hrms','dms','analytics'],
   ARRAY['Software Development','System Integration','AMC & Support','Cloud & Hosting'],20),
 ('facility','Facility Management & Housekeeping','Manpower-heavy service contracts.',
   ARRAY['tenders','procurement','projects','hrms','inventory','finance','crm','dms','analytics'],
   ARRAY['Housekeeping','Security Services','Manpower Supply','O&M Contracts'],30),
 ('manufacturing','Manufacturing & Supply','Goods manufacturers supplying against tenders and rate contracts.',
   ARRAY['tenders','procurement','inventory','projects','quality','finance','hrms','crm','dms','analytics'],
   ARRAY['Goods Supply','Rate Contract','OEM Supply','Spares'],40),
 ('electrical','Electrical & MEP Contracting','Electrical, HVAC and MEP contractors.',
   ARRAY['tenders','boq','procurement','inventory','projects','subcontractors','equipment','hse','quality','finance','hrms','dms','analytics'],
   ARRAY['Electrical Works','HVAC','Firefighting','Solar & Renewables'],50),
 ('logistics','Logistics & Transport','Transport, fleet and warehousing contracts.',
   ARRAY['tenders','procurement','equipment','inventory','projects','finance','hrms','crm','dms','analytics'],
   ARRAY['Transport Contract','Fleet Hiring','Warehousing','Last-mile Delivery'],60),
 ('healthcare','Healthcare & Medical Supply','Hospitals, diagnostics and medical equipment suppliers.',
   ARRAY['tenders','procurement','inventory','quality','finance','hrms','crm','dms','analytics'],
   ARRAY['Medical Equipment','Consumables','Diagnostic Services','Hospital O&M'],70),
 ('consulting','Consulting & PMC','Design, advisory and project management consultancy.',
   ARRAY['tenders','projects','crm','finance','hrms','dms','analytics'],
   ARRAY['Design Consultancy','PMC','Feasibility Studies','Audit & Advisory'],80),
 ('education','Education & Training','Skilling, training and institutional contracts.',
   ARRAY['tenders','procurement','projects','hrms','finance','crm','dms','analytics'],
   ARRAY['Skill Training','Institutional Supply','E-learning','Campus Services'],90),
 ('generic','General / Other','Every module enabled — pick this if none of the above fits.',
   ARRAY['tenders','boq','procurement','inventory','projects','subcontractors','equipment','hse','quality','finance','hrms','crm','dms','analytics'],
   ARRAY['Works','Goods','Services'],100)
ON CONFLICT (code) DO NOTHING;

-- 3. SLA escalation routine
CREATE OR REPLACE FUNCTION public.escalate_tender_bid_slas()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r record;
  breached int := 0;
  notified int := 0;
BEGIN
  FOR r IN
    SELECT s.id, s.tender_id, s.step_name, s.assigned_to, s.assignee_role,
           COALESCE(s.sla_due_at, s.due_at) AS deadline,
           t.tender_no, t.title,
           ts.escalate_to_role
    FROM public.tender_bid_workflow_steps s
    JOIN public.tenders t ON t.id = s.tender_id
    LEFT JOIN public.tender_workflow_template_steps ts ON ts.id = s.template_step_id
    WHERE s.sla_breached_at IS NULL
      AND COALESCE(s.status,'pending') NOT IN ('done','cancelled','skipped')
      AND COALESCE(s.sla_due_at, s.due_at) IS NOT NULL
      AND COALESCE(s.sla_due_at, s.due_at) < now()
    LIMIT 500
  LOOP
    UPDATE public.tender_bid_workflow_steps
      SET sla_breached_at = now(), status = CASE WHEN COALESCE(status,'pending') = 'pending' THEN 'blocked' ELSE status END
      WHERE id = r.id;
    breached := breached + 1;

    IF r.assigned_to IS NOT NULL THEN
      PERFORM public.notify_users(ARRAY[r.assigned_to], 'tender_sla',
        'Bid step overdue: ' || r.step_name,
        COALESCE(r.tender_no,'Tender') || ' — ' || COALESCE(r.title,'') || ' deadline passed ' || to_char(r.deadline,'DD Mon HH24:MI'),
        '/tenders/' || r.tender_id::text, 'tender_bid_workflow_steps', r.id::text);
      notified := notified + 1;
    END IF;

    IF COALESCE(r.escalate_to_role, r.assignee_role) IS NOT NULL THEN
      BEGIN
        PERFORM public.notify_role(COALESCE(r.escalate_to_role, r.assignee_role)::app_role, 'tender_sla_escalation',
          'Escalation: ' || r.step_name || ' overdue',
          COALESCE(r.tender_no,'Tender') || ' — step deadline breached, please intervene.',
          '/tenders/' || r.tender_id::text, 'tender_bid_workflow_steps', r.id::text);
        notified := notified + 1;
      EXCEPTION WHEN others THEN
        NULL;
      END;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('breached', breached, 'notified', notified, 'ran_at', now());
END;
$$;
REVOKE ALL ON FUNCTION public.escalate_tender_bid_slas() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.escalate_tender_bid_slas() TO service_role;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule('tender-sla-escalation') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'tender-sla-escalation');
    PERFORM cron.schedule('tender-sla-escalation', '0 * * * *', 'SELECT public.escalate_tender_bid_slas();');
  END IF;
END $$;

-- 4. Vendor bid portal
CREATE TABLE IF NOT EXISTS public.tender_bid_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid,
  tender_id uuid NOT NULL REFERENCES public.tenders(id) ON DELETE CASCADE,
  vendor_id uuid REFERENCES public.vendors(id) ON DELETE CASCADE,
  invited_email text,
  status text NOT NULL DEFAULT 'invited',
  scope_note text,
  due_at timestamptz,
  invited_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tender_id, vendor_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tender_bid_invites TO authenticated;
GRANT ALL ON public.tender_bid_invites TO service_role;
ALTER TABLE public.tender_bid_invites ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.tender_bid_proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid,
  tender_id uuid NOT NULL REFERENCES public.tenders(id) ON DELETE CASCADE,
  vendor_id uuid NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  price numeric,
  currency text NOT NULL DEFAULT 'INR',
  validity_days integer,
  delivery_weeks integer,
  technical_notes text,
  commercial_notes text,
  status text NOT NULL DEFAULT 'draft',
  submitted_at timestamptz,
  score numeric,
  decision_notes text,
  decided_at timestamptz,
  decided_by uuid,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tender_id, vendor_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tender_bid_proposals TO authenticated;
GRANT ALL ON public.tender_bid_proposals TO service_role;
ALTER TABLE public.tender_bid_proposals ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.tender_bid_proposal_docs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id uuid NOT NULL REFERENCES public.tender_bid_proposals(id) ON DELETE CASCADE,
  title text NOT NULL,
  doc_type text,
  file_path text,
  file_url text,
  size_bytes bigint,
  uploaded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tender_bid_proposal_docs TO authenticated;
GRANT ALL ON public.tender_bid_proposal_docs TO service_role;
ALTER TABLE public.tender_bid_proposal_docs ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_tbi_touch ON public.tender_bid_invites;
CREATE TRIGGER trg_tbi_touch BEFORE UPDATE ON public.tender_bid_invites FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS trg_tbp_touch ON public.tender_bid_proposals;
CREATE TRIGGER trg_tbp_touch BEFORE UPDATE ON public.tender_bid_proposals FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS trg_tbi_company ON public.tender_bid_invites;
CREATE TRIGGER trg_tbi_company BEFORE INSERT ON public.tender_bid_invites FOR EACH ROW EXECUTE FUNCTION public.set_company_id_default();
DROP TRIGGER IF EXISTS trg_tbp_company ON public.tender_bid_proposals;
CREATE TRIGGER trg_tbp_company BEFORE INSERT ON public.tender_bid_proposals FOR EACH ROW EXECUTE FUNCTION public.set_company_id_default();

-- invites policies
DROP POLICY IF EXISTS tbi_staff_all ON public.tender_bid_invites;
CREATE POLICY tbi_staff_all ON public.tender_bid_invites FOR ALL TO authenticated
  USING (company_id = public.current_company_id() AND public.has_any_role(auth.uid(), ARRAY['super_admin','admin','tender_manager','purchase_manager']::app_role[]))
  WITH CHECK (company_id = public.current_company_id() AND public.has_any_role(auth.uid(), ARRAY['super_admin','admin','tender_manager','purchase_manager']::app_role[]));
DROP POLICY IF EXISTS tbi_vendor_read ON public.tender_bid_invites;
CREATE POLICY tbi_vendor_read ON public.tender_bid_invites FOR SELECT TO authenticated
  USING (vendor_id = public.vendor_for_user(auth.uid()));

-- proposals policies
DROP POLICY IF EXISTS tbp_staff_read ON public.tender_bid_proposals;
CREATE POLICY tbp_staff_read ON public.tender_bid_proposals FOR SELECT TO authenticated
  USING (company_id = public.current_company_id() AND public.has_any_role(auth.uid(), ARRAY['super_admin','admin','tender_manager','purchase_manager']::app_role[]));
DROP POLICY IF EXISTS tbp_staff_decide ON public.tender_bid_proposals;
CREATE POLICY tbp_staff_decide ON public.tender_bid_proposals FOR UPDATE TO authenticated
  USING (company_id = public.current_company_id() AND public.has_any_role(auth.uid(), ARRAY['super_admin','admin','tender_manager']::app_role[]))
  WITH CHECK (company_id = public.current_company_id() AND public.has_any_role(auth.uid(), ARRAY['super_admin','admin','tender_manager']::app_role[]));
DROP POLICY IF EXISTS tbp_vendor_read ON public.tender_bid_proposals;
CREATE POLICY tbp_vendor_read ON public.tender_bid_proposals FOR SELECT TO authenticated
  USING (vendor_id = public.vendor_for_user(auth.uid()));
DROP POLICY IF EXISTS tbp_vendor_insert ON public.tender_bid_proposals;
CREATE POLICY tbp_vendor_insert ON public.tender_bid_proposals FOR INSERT TO authenticated
  WITH CHECK (vendor_id = public.vendor_for_user(auth.uid())
    AND EXISTS (SELECT 1 FROM public.tender_bid_invites i WHERE i.tender_id = tender_id AND i.vendor_id = vendor_id));
DROP POLICY IF EXISTS tbp_vendor_update ON public.tender_bid_proposals;
CREATE POLICY tbp_vendor_update ON public.tender_bid_proposals FOR UPDATE TO authenticated
  USING (vendor_id = public.vendor_for_user(auth.uid()) AND status IN ('draft','submitted'))
  WITH CHECK (vendor_id = public.vendor_for_user(auth.uid()) AND status IN ('draft','submitted'));

-- proposal docs policies
DROP POLICY IF EXISTS tbpd_staff_read ON public.tender_bid_proposal_docs;
CREATE POLICY tbpd_staff_read ON public.tender_bid_proposal_docs FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.tender_bid_proposals p WHERE p.id = proposal_id
    AND p.company_id = public.current_company_id()
    AND public.has_any_role(auth.uid(), ARRAY['super_admin','admin','tender_manager','purchase_manager']::app_role[])));
DROP POLICY IF EXISTS tbpd_vendor_read ON public.tender_bid_proposal_docs;
CREATE POLICY tbpd_vendor_read ON public.tender_bid_proposal_docs FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.tender_bid_proposals p WHERE p.id = proposal_id AND p.vendor_id = public.vendor_for_user(auth.uid())));
DROP POLICY IF EXISTS tbpd_vendor_write ON public.tender_bid_proposal_docs;
CREATE POLICY tbpd_vendor_write ON public.tender_bid_proposal_docs FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.tender_bid_proposals p WHERE p.id = proposal_id AND p.vendor_id = public.vendor_for_user(auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.tender_bid_proposals p WHERE p.id = proposal_id AND p.vendor_id = public.vendor_for_user(auth.uid()) AND p.status IN ('draft','submitted')));

-- 5. Sample tenders with documents, competitors and a scrape job
DO $$
DECLARE
  c uuid := (SELECT id FROM public.companies ORDER BY created_at LIMIT 1);
  p uuid := (SELECT id FROM public.tender_portals WHERE slug = 'gem' LIMIT 1);
  j uuid;
  t1 uuid; t2 uuid; t3 uuid;
BEGIN
  IF p IS NOT NULL THEN
    INSERT INTO public.tender_scrape_jobs (portal_id, started_at, finished_at, status, found_count, new_count, log)
    VALUES (p, now() - interval '3 hours', now() - interval '3 hours' + interval '2 minutes', 'success', 42, 3,
      jsonb_build_object('note','Sample scrape run seeded with the demo tenders'))
    RETURNING id INTO j;
  END IF;

  INSERT INTO public.tenders (tender_no, title, source, category, location, estimated_value, emd_amount, tender_fee,
    publish_date, pre_bid_date, submission_deadline, status, win_probability, company_id, source_portal_id, scrape_job_id, notes, state)
  VALUES
   ('TN-SAMPLE-001','Supply & Installation of Rooftop Solar Plant (750 kWp)','portal','Solar & Renewables','Pune, Maharashtra',
    48500000, 970000, 11800, current_date - 6, now() + interval '3 days', now() + interval '12 days', 'bid_prep', 65, c, p, j,
    'Sample tender seeded for demo — two-cover bid, EPC scope with 5-year O&M.','Maharashtra'),
   ('TN-SAMPLE-002','Annual Facility Management Services for Regional Office Complex','portal','Housekeeping','Ahmedabad, Gujarat',
    18750000, 375000, 5900, current_date - 10, now() + interval '1 day', now() + interval '7 days', 'in_review', 55, c, p, j,
    'Sample tender seeded for demo — manpower-heavy service contract, 3-year term.','Gujarat'),
   ('TN-SAMPLE-003','Development & Maintenance of Citizen Services Portal','portal','Software Development','New Delhi',
    32400000, 648000, 0, current_date - 3, now() + interval '5 days', now() + interval '18 days', 'identified', 45, c, p, j,
    'Sample tender seeded for demo — QCBS evaluation, 70:30 technical to financial weightage.','Delhi')
  ON CONFLICT DO NOTHING;

  SELECT id INTO t1 FROM public.tenders WHERE tender_no = 'TN-SAMPLE-001';
  SELECT id INTO t2 FROM public.tenders WHERE tender_no = 'TN-SAMPLE-002';
  SELECT id INTO t3 FROM public.tenders WHERE tender_no = 'TN-SAMPLE-003';

  INSERT INTO public.tender_documents (tender_id, title, doc_type) VALUES
   (t1,'NIT & Bid Document','nit'),(t1,'Technical Specifications','spec'),(t1,'Price BOQ Template','boq'),
   (t2,'NIT & Scope of Work','nit'),(t2,'Manpower Deployment Schedule','spec'),
   (t3,'RFP Document','nit'),(t3,'QCBS Evaluation Criteria','spec'),(t3,'Draft Contract','contract');

  INSERT INTO public.tender_competitors (tender_id, competitor_name, bid_price, rank, is_winner, source, notes) VALUES
   (t1,'Suryodaya Energy Pvt Ltd',47200000,1,false,'market_intel','Aggressive on module pricing'),
   (t1,'Helios EPC Ltd',49900000,2,false,'market_intel',NULL),
   (t2,'CleanSpace Facilities',18100000,1,false,'past_tender','Incumbent contractor'),
   (t3,'Civic Digital Labs',30800000,1,false,'market_intel','Strong technical scores historically'),
   (t3,'Nexgen Govtech',33500000,2,false,'market_intel',NULL);
END $$;