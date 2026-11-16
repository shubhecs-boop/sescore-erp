
-- Phase 6 security fixes: tighten write policies on expense_claims, fnf_settlements, hr_tickets

-- expense_claims: employees can only insert claims for themselves
DROP POLICY IF EXISTS expense_claims_write_self ON public.expense_claims;
CREATE POLICY expense_claims_write_self ON public.expense_claims
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.employees e WHERE e.id = expense_claims.employee_id AND e.user_id = auth.uid())
    OR has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'hr'::app_role,'accounts'::app_role,'project_manager'::app_role])
  );

-- fnf_settlements: drop blanket ALL, restrict writes to HR/Accounts/Admin
DROP POLICY IF EXISTS "fnf write auth" ON public.fnf_settlements;
CREATE POLICY fnf_insert_priv ON public.fnf_settlements
  FOR INSERT TO authenticated
  WITH CHECK (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'hr'::app_role,'accounts'::app_role]));
CREATE POLICY fnf_update_priv ON public.fnf_settlements
  FOR UPDATE TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'hr'::app_role,'accounts'::app_role]))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'hr'::app_role,'accounts'::app_role]));
CREATE POLICY fnf_delete_priv ON public.fnf_settlements
  FOR DELETE TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role]));

-- hr_tickets: drop blanket ALL; employees can only insert their own tickets; HR/admin manage
DROP POLICY IF EXISTS "hr_tickets write auth" ON public.hr_tickets;
CREATE POLICY hr_tickets_insert_self ON public.hr_tickets
  FOR INSERT TO authenticated
  WITH CHECK (
    raised_by = auth.uid()
    OR has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'hr'::app_role])
  );
CREATE POLICY hr_tickets_update_priv ON public.hr_tickets
  FOR UPDATE TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'hr'::app_role]))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'hr'::app_role]));
CREATE POLICY hr_tickets_delete_priv ON public.hr_tickets
  FOR DELETE TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role]));
