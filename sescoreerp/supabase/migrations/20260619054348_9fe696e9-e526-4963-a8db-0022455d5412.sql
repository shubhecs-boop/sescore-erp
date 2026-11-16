
-- ============================================================
-- Tenant isolation: companies + cross-tenant child tables
-- ============================================================

-- 1) companies: hide other tenants' PAN/GSTIN/address
DROP POLICY IF EXISTS companies_read_auth ON public.companies;
CREATE POLICY companies_scoped_read ON public.companies
  FOR SELECT TO authenticated
  USING (id = public.current_company_id() OR public.is_admin(auth.uid()));

-- 2) Child tables of tenders: scope SELECT via parent tenders.company_id
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'tender_bid_workflow_steps','tender_eligibility_items','tender_oem_compliance',
    'tender_queries','tender_pre_bid_meetings','tender_milestones'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I',
      CASE t
        WHEN 'tender_bid_workflow_steps' THEN 'bws_r'
        WHEN 'tender_eligibility_items'  THEN 'tei_r'
        WHEN 'tender_oem_compliance'     THEN 'toc_r'
        WHEN 'tender_queries'            THEN 'tq_r'
        WHEN 'tender_pre_bid_meetings'   THEN 'tpbm_r'
        WHEN 'tender_milestones'         THEN 'tm_r'
      END, t);
  END LOOP;
END$$;

-- Drop any other "_r"/"read_priv" SELECT policies we are replacing
DROP POLICY IF EXISTS tender_bid_workflow_steps_read_priv ON public.tender_bid_workflow_steps;
DROP POLICY IF EXISTS tender_eligibility_items_read_priv ON public.tender_eligibility_items;
DROP POLICY IF EXISTS tender_milestones_read_priv ON public.tender_milestones;

CREATE POLICY bws_scoped_read ON public.tender_bid_workflow_steps
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.tenders t WHERE t.id = tender_id
    AND (t.company_id = public.current_company_id() OR public.is_admin(auth.uid()))));

CREATE POLICY tei_scoped_read ON public.tender_eligibility_items
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.tenders t WHERE t.id = tender_id
    AND (t.company_id = public.current_company_id() OR public.is_admin(auth.uid()))));

CREATE POLICY toc_scoped_read ON public.tender_oem_compliance
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.tenders t WHERE t.id = tender_id
    AND (t.company_id = public.current_company_id() OR public.is_admin(auth.uid()))));

CREATE POLICY tq_scoped_read ON public.tender_queries
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.tenders t WHERE t.id = tender_id
    AND (t.company_id = public.current_company_id() OR public.is_admin(auth.uid()))));

CREATE POLICY tpbm_scoped_read ON public.tender_pre_bid_meetings
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.tenders t WHERE t.id = tender_id
    AND (t.company_id = public.current_company_id() OR public.is_admin(auth.uid()))));

CREATE POLICY tm_scoped_read ON public.tender_milestones
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.tenders t WHERE t.id = tender_id
    AND (t.company_id = public.current_company_id() OR public.is_admin(auth.uid()))));

-- 3) boq_items / boq_versions / quotation_lines via boqs.company_id / quotations.company_id
DROP POLICY IF EXISTS boq_items_read_all ON public.boq_items;
CREATE POLICY boq_items_scoped_read ON public.boq_items
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.boqs b WHERE b.id = boq_id
    AND (b.company_id = public.current_company_id() OR public.is_admin(auth.uid()))));

DROP POLICY IF EXISTS bv_r ON public.boq_versions;
CREATE POLICY bv_scoped_read ON public.boq_versions
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.boqs b WHERE b.id = boq_id
    AND (b.company_id = public.current_company_id() OR public.is_admin(auth.uid()))));

DROP POLICY IF EXISTS quotation_lines_r ON public.quotation_lines;
DROP POLICY IF EXISTS quotation_lines_read_priv ON public.quotation_lines;
CREATE POLICY ql_scoped_read ON public.quotation_lines
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.quotations q WHERE q.id = quotation_id
    AND (q.company_id = public.current_company_id() OR public.is_admin(auth.uid()))));

-- 4) ra_bill_lines / sc_ra_bill_lines via parent.company_id
DROP POLICY IF EXISTS ra_lines_r ON public.ra_bill_lines;
CREATE POLICY ra_lines_scoped_read ON public.ra_bill_lines
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.ra_bills rb WHERE rb.id = ra_bill_id
    AND (rb.company_id = public.current_company_id() OR public.is_admin(auth.uid()))));

DROP POLICY IF EXISTS sc_ral_r ON public.sc_ra_bill_lines;
CREATE POLICY sc_ral_scoped_read ON public.sc_ra_bill_lines
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.sc_ra_bills sb WHERE sb.id = sc_bill_id
    AND (sb.company_id = public.current_company_id() OR public.is_admin(auth.uid()))));

-- 5) sc_retention_releases via projects.company_id
DROP POLICY IF EXISTS retrel_r ON public.sc_retention_releases;
CREATE POLICY retrel_scoped_read ON public.sc_retention_releases
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id
    AND (p.company_id = public.current_company_id() OR public.is_admin(auth.uid()))));

-- 6) approvals: scope to actor + admins (no tenant column available)
DROP POLICY IF EXISTS ar_r ON public.approval_requests;
CREATE POLICY ar_scoped_read ON public.approval_requests
  FOR SELECT TO authenticated
  USING (raised_by = auth.uid() OR public.has_any_role(auth.uid(),
    ARRAY['super_admin'::app_role,'admin'::app_role,'director'::app_role,'accounts'::app_role,'hr'::app_role,'project_manager'::app_role,'purchase_manager'::app_role]));

DROP POLICY IF EXISTS aa_r ON public.approval_actions;
CREATE POLICY aa_scoped_read ON public.approval_actions
  FOR SELECT TO authenticated
  USING (acted_by = auth.uid() OR EXISTS (SELECT 1 FROM public.approval_requests r
    WHERE r.id = request_id AND r.raised_by = auth.uid())
    OR public.has_any_role(auth.uid(),
      ARRAY['super_admin'::app_role,'admin'::app_role,'director'::app_role,'accounts'::app_role,'hr'::app_role,'project_manager'::app_role,'purchase_manager'::app_role]));

DROP POLICY IF EXISTS pa_read_all ON public.procurement_approvals;
CREATE POLICY pa_scoped_read ON public.procurement_approvals
  FOR SELECT TO authenticated
  USING (actor_id = auth.uid() OR public.has_any_role(auth.uid(),
    ARRAY['super_admin'::app_role,'admin'::app_role,'director'::app_role,'accounts'::app_role,'purchase_manager'::app_role,'project_manager'::app_role]));

-- 7) fixed_asset_depreciation via fixed_assets.company_id (replace USING(true))
DROP POLICY IF EXISTS fad_read ON public.fixed_asset_depreciation;
CREATE POLICY fad_scoped_read ON public.fixed_asset_depreciation
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.fixed_assets fa WHERE fa.id = asset_id
    AND (fa.company_id = public.current_company_id() OR public.is_admin(auth.uid()))));
