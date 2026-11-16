
DROP POLICY IF EXISTS emp_read_priv ON public.employees;
CREATE POLICY emp_read_priv ON public.employees
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin(auth.uid())
    OR public.is_global_viewer()
    OR (
      has_any_role(auth.uid(), ARRAY['admin'::app_role,'hr'::app_role,'accounts'::app_role])
      AND company_id = public.current_company_id()
    )
  );

DROP POLICY IF EXISTS clients_read_priv ON public.clients;
CREATE POLICY clients_read_priv ON public.clients
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin(auth.uid())
    OR public.is_global_viewer()
    OR (
      has_any_role(auth.uid(), ARRAY['admin'::app_role,'accounts'::app_role,'project_manager'::app_role,'tender_manager'::app_role,'hr'::app_role])
      AND company_id = public.current_company_id()
    )
  );

DROP POLICY IF EXISTS ba_read_priv ON public.bank_accounts;
CREATE POLICY ba_read_priv ON public.bank_accounts
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin(auth.uid())
    OR public.is_global_viewer()
    OR (
      has_any_role(auth.uid(), ARRAY['admin'::app_role,'director'::app_role,'accounts'::app_role])
      AND company_id = public.current_company_id()
    )
  );
