
CREATE TABLE public.tender_competitors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tender_id uuid NOT NULL,
  competitor_name text NOT NULL,
  bid_price numeric,
  rank int,
  is_winner boolean DEFAULT false,
  source text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid
);

CREATE INDEX idx_tender_competitors_tender ON public.tender_competitors(tender_id);
CREATE INDEX idx_tender_competitors_name ON public.tender_competitors(competitor_name);

ALTER TABLE public.tender_competitors ENABLE ROW LEVEL SECURITY;

CREATE POLICY tc_read_all ON public.tender_competitors FOR SELECT TO authenticated USING (true);
CREATE POLICY tc_priv_write ON public.tender_competitors FOR ALL TO authenticated
  USING (is_admin(auth.uid()) OR has_role(auth.uid(),'tender_manager'::app_role))
  WITH CHECK (is_admin(auth.uid()) OR has_role(auth.uid(),'tender_manager'::app_role));
