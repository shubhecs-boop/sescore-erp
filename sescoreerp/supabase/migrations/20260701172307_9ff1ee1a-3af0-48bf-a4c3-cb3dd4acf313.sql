
-- ============================================================
-- 1. Rescope the write-ALL policies on 11 tables to the user's company
-- ============================================================

DROP POLICY IF EXISTS "pi_w" ON public.purchase_indents;
CREATE POLICY "pi_w" ON public.purchase_indents FOR ALL
  USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'purchase_manager'::app_role,'project_manager'::app_role])
         AND (is_global_viewer() OR company_id = current_company_id()))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'purchase_manager'::app_role,'project_manager'::app_role])
              AND (is_global_viewer() OR company_id = current_company_id()));

DROP POLICY IF EXISTS "wo_w" ON public.work_orders;
CREATE POLICY "wo_w" ON public.work_orders FOR ALL
  USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'project_manager'::app_role])
         AND (is_global_viewer() OR company_id = current_company_id()))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'project_manager'::app_role])
              AND (is_global_viewer() OR company_id = current_company_id()));

DROP POLICY IF EXISTS "snag_w" ON public.snags;
CREATE POLICY "snag_w" ON public.snags FOR ALL
  USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'project_manager'::app_role,'site_engineer'::app_role,'employee'::app_role])
         AND (is_global_viewer() OR company_id = current_company_id()))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'project_manager'::app_role,'site_engineer'::app_role,'employee'::app_role])
              AND (is_global_viewer() OR company_id = current_company_id()));

DROP POLICY IF EXISTS "rfi_w" ON public.rfis;
CREATE POLICY "rfi_w" ON public.rfis FOR ALL
  USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'project_manager'::app_role,'site_engineer'::app_role])
         AND (is_global_viewer() OR company_id = current_company_id()))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'project_manager'::app_role,'site_engineer'::app_role])
              AND (is_global_viewer() OR company_id = current_company_id()));

DROP POLICY IF EXISTS "ra_w" ON public.ra_bills;
CREATE POLICY "ra_w" ON public.ra_bills FOR ALL
  USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'accounts'::app_role,'project_manager'::app_role])
         AND (is_global_viewer() OR company_id = current_company_id()))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'accounts'::app_role,'project_manager'::app_role])
              AND (is_global_viewer() OR company_id = current_company_id()));

DROP POLICY IF EXISTS "sc_ra_w" ON public.sc_ra_bills;
CREATE POLICY "sc_ra_w" ON public.sc_ra_bills FOR ALL
  USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'project_manager'::app_role,'accounts'::app_role])
         AND (is_global_viewer() OR company_id = current_company_id()))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'project_manager'::app_role,'accounts'::app_role])
              AND (is_global_viewer() OR company_id = current_company_id()));

DROP POLICY IF EXISTS "bc_w" ON public.sc_back_charges;
CREATE POLICY "bc_w" ON public.sc_back_charges FOR ALL
  USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'project_manager'::app_role,'accounts'::app_role])
         AND (is_global_viewer() OR company_id = current_company_id()))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'project_manager'::app_role,'accounts'::app_role])
              AND (is_global_viewer() OR company_id = current_company_id()));

DROP POLICY IF EXISTS "w" ON public.bbs_entries;
CREATE POLICY "bbs_w" ON public.bbs_entries FOR ALL
  USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'project_manager'::app_role,'site_engineer'::app_role])
         AND (is_global_viewer() OR company_id = current_company_id()))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'project_manager'::app_role,'site_engineer'::app_role])
              AND (is_global_viewer() OR company_id = current_company_id()));

DROP POLICY IF EXISTS "w" ON public.drawing_register;
CREATE POLICY "dr_w" ON public.drawing_register FOR ALL
  USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'project_manager'::app_role,'site_engineer'::app_role])
         AND (is_global_viewer() OR company_id = current_company_id()))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'project_manager'::app_role,'site_engineer'::app_role])
              AND (is_global_viewer() OR company_id = current_company_id()));

DROP POLICY IF EXISTS "quotations_w" ON public.quotations;
CREATE POLICY "quotations_w" ON public.quotations FOR ALL
  USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'tender_manager'::app_role])
         AND (is_global_viewer() OR company_id = current_company_id()))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'tender_manager'::app_role])
              AND (is_global_viewer() OR company_id = current_company_id()));

DROP POLICY IF EXISTS "fa_write" ON public.fixed_assets;
CREATE POLICY "fa_write" ON public.fixed_assets FOR ALL
  USING ((is_admin(auth.uid()) OR has_role(auth.uid(), 'accounts'::app_role))
         AND (is_global_viewer() OR company_id = current_company_id()))
  WITH CHECK ((is_admin(auth.uid()) OR has_role(auth.uid(), 'accounts'::app_role))
              AND (is_global_viewer() OR company_id = current_company_id()));

-- ============================================================
-- 2. Audit log retention
-- ============================================================

CREATE POLICY "audit_admin_delete" ON public.audit_log FOR DELETE
  USING (is_admin(auth.uid()));

CREATE OR REPLACE FUNCTION public.purge_old_audit_logs()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  deleted integer;
BEGIN
  DELETE FROM public.audit_log
   WHERE created_at < (now() - interval '2 years');
  GET DIAGNOSTICS deleted = ROW_COUNT;
  RETURN deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.purge_old_audit_logs() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.purge_old_audit_logs() TO service_role;
