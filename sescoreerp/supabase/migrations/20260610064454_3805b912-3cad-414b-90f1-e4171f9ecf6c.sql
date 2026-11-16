
-- 1) attendance_regularization: restrict write
DROP POLICY IF EXISTS "att_reg write auth" ON public.attendance_regularization;

CREATE POLICY "att_reg_insert_self"
  ON public.attendance_regularization
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.employees e
      WHERE e.id = attendance_regularization.employee_id
        AND e.user_id = auth.uid()
    )
    OR public.has_any_role(auth.uid(),
        ARRAY['super_admin','admin','hr','project_manager']::public.app_role[])
  );

CREATE POLICY "att_reg_update_priv"
  ON public.attendance_regularization
  FOR UPDATE TO authenticated
  USING (public.has_any_role(auth.uid(),
          ARRAY['super_admin','admin','hr','project_manager']::public.app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(),
          ARRAY['super_admin','admin','hr','project_manager']::public.app_role[]));

CREATE POLICY "att_reg_delete_priv"
  ON public.attendance_regularization
  FOR DELETE TO authenticated
  USING (public.has_any_role(auth.uid(),
          ARRAY['super_admin','admin','hr','project_manager']::public.app_role[]));

-- 2) employee_loans: only HR/accounts/admin can write
DROP POLICY IF EXISTS "employee_loans write auth" ON public.employee_loans;

CREATE POLICY "loans_write_priv"
  ON public.employee_loans
  FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(),
          ARRAY['super_admin','admin','hr','accounts']::public.app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(),
          ARRAY['super_admin','admin','hr','accounts']::public.app_role[]));

-- 3) employees: drop overly-broad company-wide read; rely on emp_read_priv / emp_read_self / emp_read_manager
DROP POLICY IF EXISTS "company_scope_select" ON public.employees;
