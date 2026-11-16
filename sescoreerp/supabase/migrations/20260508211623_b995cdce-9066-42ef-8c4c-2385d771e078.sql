
CREATE TABLE IF NOT EXISTS public.payroll_sla_settings (
  id text PRIMARY KEY DEFAULT 'global',
  reminder_hours integer NOT NULL DEFAULT 24 CHECK (reminder_hours > 0),
  escalation_hours integer NOT NULL DEFAULT 48 CHECK (escalation_hours > 0),
  enabled boolean NOT NULL DEFAULT true,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.payroll_sla_settings (id) VALUES ('global') ON CONFLICT DO NOTHING;

ALTER TABLE public.payroll_sla_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "sla_read_all" ON public.payroll_sla_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "sla_priv_write" ON public.payroll_sla_settings FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'hr'::public.app_role) OR public.has_role(auth.uid(),'accounts'::public.app_role))
  WITH CHECK (public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'hr'::public.app_role) OR public.has_role(auth.uid(),'accounts'::public.app_role));

ALTER TABLE public.payroll_runs
  ADD COLUMN IF NOT EXISTS reminder_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS escalation_sent_at timestamptz;
