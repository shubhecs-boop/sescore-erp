
-- Helper: is the given employee row's reporting manager the current user?
CREATE OR REPLACE FUNCTION public.is_reporting_manager_of(_emp_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.employees mgr
    JOIN public.employees rep ON rep.reporting_manager_id = mgr.id
    WHERE mgr.user_id = auth.uid() AND rep.id = _emp_id
  );
$$;

-- Helper: does the given employee row belong to the current user?
CREATE OR REPLACE FUNCTION public.is_my_employee_record(_emp_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.employees e
    WHERE e.id = _emp_id AND e.user_id = auth.uid()
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_reporting_manager_of(uuid) TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION public.is_my_employee_record(uuid) TO authenticated, anon, service_role;

-- Replace recursive policy on employees
DROP POLICY IF EXISTS emp_read_manager ON public.employees;
CREATE POLICY emp_read_manager ON public.employees
  FOR SELECT TO authenticated
  USING (public.is_reporting_manager_of(id));

-- Rewrite attendance/leave/payslip policies that subquery employees
DROP POLICY IF EXISTS att_self_or_admin_read ON public.attendance;
CREATE POLICY att_self_or_admin_read ON public.attendance
  FOR SELECT TO authenticated
  USING (
    public.is_my_employee_record(employee_id)
    OR public.is_admin(auth.uid())
    OR public.has_role(auth.uid(), 'hr'::app_role)
    OR public.has_role(auth.uid(), 'project_manager'::app_role)
  );

DROP POLICY IF EXISTS att_self_update ON public.attendance;
CREATE POLICY att_self_update ON public.attendance
  FOR UPDATE TO authenticated
  USING (
    public.is_my_employee_record(employee_id)
    OR public.is_admin(auth.uid())
    OR public.has_role(auth.uid(), 'hr'::app_role)
  );

DROP POLICY IF EXISTS leave_read ON public.leave_requests;
CREATE POLICY leave_read ON public.leave_requests
  FOR SELECT TO authenticated
  USING (
    public.is_my_employee_record(employee_id)
    OR public.is_admin(auth.uid())
    OR public.has_role(auth.uid(), 'hr'::app_role)
    OR public.has_role(auth.uid(), 'project_manager'::app_role)
  );

DROP POLICY IF EXISTS payslip_self_or_priv_read ON public.payslips;
CREATE POLICY payslip_self_or_priv_read ON public.payslips
  FOR SELECT TO authenticated
  USING (
    public.is_my_employee_record(employee_id)
    OR public.is_admin(auth.uid())
    OR public.has_role(auth.uid(), 'hr'::app_role)
    OR public.has_role(auth.uid(), 'accounts'::app_role)
  );
