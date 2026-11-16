CREATE TABLE IF NOT EXISTS public.shifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  start_time time NOT NULL DEFAULT '09:00',
  end_time time NOT NULL DEFAULT '18:00',
  grace_minutes integer NOT NULL DEFAULT 10,
  weekly_off_days integer[] NOT NULL DEFAULT ARRAY[0],
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.employee_shifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  shift_id uuid NOT NULL REFERENCES public.shifts(id) ON DELETE RESTRICT,
  effective_from date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(employee_id, effective_from)
);

CREATE INDEX IF NOT EXISTS idx_emp_shifts_emp ON public.employee_shifts(employee_id, effective_from DESC);

ALTER TABLE public.shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_shifts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "shifts_read_all" ON public.shifts FOR SELECT TO authenticated USING (true);
CREATE POLICY "shifts_priv_write" ON public.shifts FOR ALL TO authenticated
  USING (is_admin(auth.uid()) OR has_role(auth.uid(),'hr'::app_role))
  WITH CHECK (is_admin(auth.uid()) OR has_role(auth.uid(),'hr'::app_role));

CREATE POLICY "emp_shifts_read_all" ON public.employee_shifts FOR SELECT TO authenticated USING (true);
CREATE POLICY "emp_shifts_priv_write" ON public.employee_shifts FOR ALL TO authenticated
  USING (is_admin(auth.uid()) OR has_role(auth.uid(),'hr'::app_role))
  WITH CHECK (is_admin(auth.uid()) OR has_role(auth.uid(),'hr'::app_role));

CREATE TRIGGER shifts_updated_at BEFORE UPDATE ON public.shifts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.shifts (name, start_time, end_time, grace_minutes, weekly_off_days, is_default)
VALUES ('General (9–6, Sun off)', '09:00', '18:00', 10, ARRAY[0], true)
ON CONFLICT (name) DO NOTHING;