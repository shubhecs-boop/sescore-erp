
-- 1. statutory_returns — remove open policies
DROP POLICY IF EXISTS "stat ret write auth" ON public.statutory_returns;
DROP POLICY IF EXISTS "stat ret read auth" ON public.statutory_returns;
CREATE POLICY statutory_returns_write_priv ON public.statutory_returns
  FOR ALL TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'accounts'::app_role,'director'::app_role]))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'accounts'::app_role,'director'::app_role]));

-- 2. travel_requests
DROP POLICY IF EXISTS "travel_requests write auth" ON public.travel_requests;
CREATE POLICY travel_requests_insert_self ON public.travel_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.employees e WHERE e.id = travel_requests.employee_id AND e.user_id = auth.uid())
    OR has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'hr'::app_role,'project_manager'::app_role])
  );
CREATE POLICY travel_requests_update_self_or_priv ON public.travel_requests
  FOR UPDATE TO authenticated
  USING (
    (EXISTS (SELECT 1 FROM public.employees e WHERE e.id = travel_requests.employee_id AND e.user_id = auth.uid()) AND status IN ('draft','pending'))
    OR has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'hr'::app_role,'project_manager'::app_role])
  )
  WITH CHECK (
    (EXISTS (SELECT 1 FROM public.employees e WHERE e.id = travel_requests.employee_id AND e.user_id = auth.uid()) AND status IN ('draft','pending'))
    OR has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'hr'::app_role,'project_manager'::app_role])
  );
CREATE POLICY travel_requests_delete_priv ON public.travel_requests
  FOR DELETE TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'hr'::app_role]));

-- 3. Server-only tables — admin-only RLS (service_role bypasses anyway)
CREATE POLICY app_config_admin_all ON public.app_config
  FOR ALL TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role]))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role]));

CREATE POLICY rate_limits_admin_all ON public.rate_limits
  FOR ALL TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role]))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role]));

CREATE POLICY tpc_admin_all ON public.tender_portal_credentials
  FOR ALL TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'tender_manager'::app_role]))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'tender_manager'::app_role]));

-- 4. equipment_transfer_audit — restrict insert (triggers still work as table owner)
DROP POLICY IF EXISTS eqta_insert ON public.equipment_transfer_audit;
CREATE POLICY eqta_insert ON public.equipment_transfer_audit
  FOR INSERT TO authenticated
  WITH CHECK (actor_id = auth.uid() OR has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role]));

-- 5. action_roles — pin search_path
ALTER FUNCTION public.action_roles(text) SET search_path = public;

-- 6. Revoke execute on all SECURITY DEFINER functions from anon/public
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure::text AS sig
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prosecdef
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', r.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', r.sig);
  END LOOP;
END $$;
