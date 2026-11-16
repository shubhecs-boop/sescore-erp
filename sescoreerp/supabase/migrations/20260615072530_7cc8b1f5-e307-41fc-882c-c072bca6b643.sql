
CREATE TABLE IF NOT EXISTS public.user_route_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  route_key text NOT NULL,
  allowed boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, route_key)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_route_overrides TO authenticated;
GRANT ALL ON public.user_route_overrides TO service_role;

ALTER TABLE public.user_route_overrides ENABLE ROW LEVEL SECURITY;

CREATE POLICY "uro_self_read"
  ON public.user_route_overrides FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "uro_admin_write"
  ON public.user_route_overrides FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'super_admin'));

CREATE OR REPLACE FUNCTION public.touch_user_route_overrides()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

DROP TRIGGER IF EXISTS user_route_overrides_touch ON public.user_route_overrides;
CREATE TRIGGER user_route_overrides_touch
  BEFORE UPDATE ON public.user_route_overrides
  FOR EACH ROW EXECUTE FUNCTION public.touch_user_route_overrides();

CREATE INDEX IF NOT EXISTS idx_uro_user ON public.user_route_overrides(user_id);
