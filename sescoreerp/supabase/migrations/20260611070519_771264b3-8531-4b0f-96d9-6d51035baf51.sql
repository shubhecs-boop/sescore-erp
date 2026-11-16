
-- ppe_issuance: drop blanket write
DROP POLICY IF EXISTS "ppe write auth" ON public.ppe_issuance;
CREATE POLICY ppe_write_priv ON public.ppe_issuance
  FOR ALL TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'hr'::app_role,'site_engineer'::app_role,'project_manager'::app_role]))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'hr'::app_role,'site_engineer'::app_role,'project_manager'::app_role]));

-- safety_inductions: drop blanket write
DROP POLICY IF EXISTS "saf ind write auth" ON public.safety_inductions;
CREATE POLICY safety_inductions_write_priv ON public.safety_inductions
  FOR ALL TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'hr'::app_role,'site_engineer'::app_role,'project_manager'::app_role]))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'hr'::app_role,'site_engineer'::app_role,'project_manager'::app_role]));

-- record_change_log: restrict read to admins
DROP POLICY IF EXISTS rcl_read ON public.record_change_log;
CREATE POLICY rcl_read_admin ON public.record_change_log
  FOR SELECT TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role]));
