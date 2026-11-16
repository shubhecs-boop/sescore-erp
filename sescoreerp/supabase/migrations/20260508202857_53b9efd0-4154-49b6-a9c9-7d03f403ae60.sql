
CREATE TABLE public.leave_balances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  year integer NOT NULL,
  leave_type leave_type NOT NULL,
  allocated numeric NOT NULL DEFAULT 0,
  used numeric NOT NULL DEFAULT 0,
  carried_forward numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employee_id, year, leave_type)
);
ALTER TABLE public.leave_balances ENABLE ROW LEVEL SECURITY;

CREATE POLICY lb_self_or_priv_read ON public.leave_balances FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM employees e WHERE e.id = leave_balances.employee_id AND e.user_id = auth.uid())
    OR is_admin(auth.uid()) OR has_role(auth.uid(),'hr') OR has_role(auth.uid(),'project_manager')
  );

CREATE POLICY lb_priv_write ON public.leave_balances FOR ALL TO authenticated
  USING (is_admin(auth.uid()) OR has_role(auth.uid(),'hr'))
  WITH CHECK (is_admin(auth.uid()) OR has_role(auth.uid(),'hr'));

CREATE INDEX idx_lb_emp_year ON public.leave_balances(employee_id, year);
CREATE TRIGGER trg_lb_updated BEFORE UPDATE ON public.leave_balances FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Seed defaults helper
CREATE OR REPLACE FUNCTION public.seed_leave_balances(_employee_id uuid, _year integer)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.leave_balances (employee_id, year, leave_type, allocated)
  VALUES
    (_employee_id, _year, 'casual', 12),
    (_employee_id, _year, 'sick', 12),
    (_employee_id, _year, 'earned', 18),
    (_employee_id, _year, 'comp_off', 0)
  ON CONFLICT (employee_id, year, leave_type) DO NOTHING;
END;
$$;
