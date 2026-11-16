CREATE TABLE public.company_holidays (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  holiday_date DATE NOT NULL UNIQUE,
  name TEXT NOT NULL,
  is_optional BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.company_holidays ENABLE ROW LEVEL SECURITY;

CREATE POLICY holidays_read_all ON public.company_holidays FOR SELECT TO authenticated USING (true);
CREATE POLICY holidays_priv_write ON public.company_holidays FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()) OR public.has_role(auth.uid(), 'hr'::public.app_role))
  WITH CHECK (public.is_admin(auth.uid()) OR public.has_role(auth.uid(), 'hr'::public.app_role));

CREATE TRIGGER company_holidays_updated_at BEFORE UPDATE ON public.company_holidays
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_company_holidays_date ON public.company_holidays(holiday_date);