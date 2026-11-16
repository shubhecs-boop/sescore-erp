
CREATE TABLE public.credit_debit_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  note_no TEXT UNIQUE,
  note_type TEXT NOT NULL CHECK (note_type IN ('credit','debit')),
  party_type TEXT NOT NULL CHECK (party_type IN ('customer','vendor')),
  client_id UUID REFERENCES public.clients(id),
  vendor_id UUID REFERENCES public.vendors(id),
  project_id UUID REFERENCES public.projects(id),
  reference_invoice_id UUID,
  reference_invoice_no TEXT,
  note_date DATE NOT NULL DEFAULT CURRENT_DATE,
  reason TEXT NOT NULL,
  taxable_amount NUMERIC(16,2) NOT NULL DEFAULT 0,
  gst_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  total NUMERIC(16,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','issued','adjusted','cancelled')),
  notes TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    (party_type = 'customer' AND client_id IS NOT NULL) OR
    (party_type = 'vendor'   AND vendor_id IS NOT NULL)
  )
);
CREATE INDEX idx_cdn_party ON public.credit_debit_notes(party_type, client_id, vendor_id);
CREATE INDEX idx_cdn_date  ON public.credit_debit_notes(note_date DESC);

CREATE TRIGGER trg_cdn_updated
  BEFORE UPDATE ON public.credit_debit_notes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.credit_debit_notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "cdn_read" ON public.credit_debit_notes
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "cdn_write" ON public.credit_debit_notes
  FOR ALL TO authenticated
  USING (is_admin(auth.uid()) OR has_role(auth.uid(),'accounts'))
  WITH CHECK (is_admin(auth.uid()) OR has_role(auth.uid(),'accounts'));


CREATE TABLE public.fixed_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_code TEXT UNIQUE,
  name TEXT NOT NULL,
  category TEXT,
  location TEXT,
  project_id UUID REFERENCES public.projects(id),
  purchase_date DATE NOT NULL,
  purchase_cost NUMERIC(16,2) NOT NULL,
  salvage_value NUMERIC(14,2) NOT NULL DEFAULT 0,
  useful_life_years NUMERIC(6,2) NOT NULL DEFAULT 5,
  method TEXT NOT NULL DEFAULT 'slm' CHECK (method IN ('slm','wdv')),
  wdv_rate_pct NUMERIC(6,3),
  accumulated_depreciation NUMERIC(16,2) NOT NULL DEFAULT 0,
  current_wdv NUMERIC(16,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','disposed','written_off')),
  disposal_date DATE,
  disposal_value NUMERIC(14,2),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_fa_status ON public.fixed_assets(status);
CREATE INDEX idx_fa_cat    ON public.fixed_assets(category);

CREATE TRIGGER trg_fa_updated
  BEFORE UPDATE ON public.fixed_assets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.fixed_assets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fa_read" ON public.fixed_assets
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "fa_write" ON public.fixed_assets
  FOR ALL TO authenticated
  USING (is_admin(auth.uid()) OR has_role(auth.uid(),'accounts'))
  WITH CHECK (is_admin(auth.uid()) OR has_role(auth.uid(),'accounts'));


CREATE TABLE public.fixed_asset_depreciation (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id UUID NOT NULL REFERENCES public.fixed_assets(id) ON DELETE CASCADE,
  period_year INT NOT NULL,
  period_month INT NOT NULL CHECK (period_month BETWEEN 1 AND 12),
  depreciation_amount NUMERIC(14,2) NOT NULL,
  opening_wdv NUMERIC(16,2) NOT NULL,
  closing_wdv NUMERIC(16,2) NOT NULL,
  posted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  posted_by UUID,
  UNIQUE (asset_id, period_year, period_month)
);
CREATE INDEX idx_fad_asset ON public.fixed_asset_depreciation(asset_id);
CREATE INDEX idx_fad_period ON public.fixed_asset_depreciation(period_year, period_month);

ALTER TABLE public.fixed_asset_depreciation ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fad_read" ON public.fixed_asset_depreciation
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "fad_write" ON public.fixed_asset_depreciation
  FOR ALL TO authenticated
  USING (is_admin(auth.uid()) OR has_role(auth.uid(),'accounts'))
  WITH CHECK (is_admin(auth.uid()) OR has_role(auth.uid(),'accounts'));
