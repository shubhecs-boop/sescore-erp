
-- Vendor scorecards
CREATE TABLE public.vendor_scorecards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL,
  period TEXT NOT NULL,
  quality_score NUMERIC(5,2) NOT NULL DEFAULT 0,
  delivery_score NUMERIC(5,2) NOT NULL DEFAULT 0,
  price_score NUMERIC(5,2) NOT NULL DEFAULT 0,
  compliance_score NUMERIC(5,2) NOT NULL DEFAULT 0,
  total_score NUMERIC(5,2) GENERATED ALWAYS AS (
    (COALESCE(quality_score,0) + COALESCE(delivery_score,0) + COALESCE(price_score,0) + COALESCE(compliance_score,0)) / 4
  ) STORED,
  remarks TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vendor_scorecards TO authenticated;
GRANT ALL ON public.vendor_scorecards TO service_role;
ALTER TABLE public.vendor_scorecards ENABLE ROW LEVEL SECURITY;
CREATE POLICY "vs read" ON public.vendor_scorecards FOR SELECT TO authenticated USING (true);
CREATE POLICY "vs write" ON public.vendor_scorecards FOR ALL TO authenticated
  USING (has_role(auth.uid(),'admin') OR has_role(auth.uid(),'super_admin') OR has_role(auth.uid(),'purchase_manager') OR has_role(auth.uid(),'accounts'))
  WITH CHECK (has_role(auth.uid(),'admin') OR has_role(auth.uid(),'super_admin') OR has_role(auth.uid(),'purchase_manager') OR has_role(auth.uid(),'accounts'));

-- Rate contracts
CREATE TABLE public.rate_contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_no TEXT NOT NULL,
  vendor_id UUID NOT NULL,
  title TEXT,
  valid_from DATE NOT NULL,
  valid_to DATE NOT NULL,
  contract_value NUMERIC(15,2) NOT NULL DEFAULT 0,
  drawn_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  remarks TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.rate_contracts TO authenticated;
GRANT ALL ON public.rate_contracts TO service_role;
ALTER TABLE public.rate_contracts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "rc read" ON public.rate_contracts FOR SELECT TO authenticated USING (true);
CREATE POLICY "rc write" ON public.rate_contracts FOR ALL TO authenticated
  USING (has_role(auth.uid(),'admin') OR has_role(auth.uid(),'super_admin') OR has_role(auth.uid(),'purchase_manager') OR has_role(auth.uid(),'accounts'))
  WITH CHECK (has_role(auth.uid(),'admin') OR has_role(auth.uid(),'super_admin') OR has_role(auth.uid(),'purchase_manager') OR has_role(auth.uid(),'accounts'));

CREATE TABLE public.rate_contract_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES public.rate_contracts(id) ON DELETE CASCADE,
  item_id UUID,
  description TEXT NOT NULL,
  uom TEXT,
  rate NUMERIC(15,2) NOT NULL DEFAULT 0,
  quantity_cap NUMERIC(15,2),
  drawn_qty NUMERIC(15,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.rate_contract_items TO authenticated;
GRANT ALL ON public.rate_contract_items TO service_role;
ALTER TABLE public.rate_contract_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "rci read" ON public.rate_contract_items FOR SELECT TO authenticated USING (true);
CREATE POLICY "rci write" ON public.rate_contract_items FOR ALL TO authenticated
  USING (has_role(auth.uid(),'admin') OR has_role(auth.uid(),'super_admin') OR has_role(auth.uid(),'purchase_manager') OR has_role(auth.uid(),'accounts'))
  WITH CHECK (has_role(auth.uid(),'admin') OR has_role(auth.uid(),'super_admin') OR has_role(auth.uid(),'purchase_manager') OR has_role(auth.uid(),'accounts'));

-- Stores indents (site-originated)
CREATE TABLE public.stores_indents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  indent_no TEXT NOT NULL,
  project_id UUID,
  warehouse_id UUID,
  requested_by UUID,
  required_by DATE,
  status TEXT NOT NULL DEFAULT 'open',
  consolidated_into UUID,
  remarks TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.stores_indents TO authenticated;
GRANT ALL ON public.stores_indents TO service_role;
ALTER TABLE public.stores_indents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "si read" ON public.stores_indents FOR SELECT TO authenticated USING (true);
CREATE POLICY "si write" ON public.stores_indents FOR ALL TO authenticated
  USING (has_role(auth.uid(),'admin') OR has_role(auth.uid(),'super_admin') OR has_role(auth.uid(),'store_keeper') OR has_role(auth.uid(),'site_engineer') OR has_role(auth.uid(),'project_manager') OR has_role(auth.uid(),'purchase_manager'))
  WITH CHECK (has_role(auth.uid(),'admin') OR has_role(auth.uid(),'super_admin') OR has_role(auth.uid(),'store_keeper') OR has_role(auth.uid(),'site_engineer') OR has_role(auth.uid(),'project_manager') OR has_role(auth.uid(),'purchase_manager'));

CREATE TABLE public.stores_indent_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  indent_id UUID NOT NULL REFERENCES public.stores_indents(id) ON DELETE CASCADE,
  item_id UUID,
  description TEXT NOT NULL,
  uom TEXT,
  qty NUMERIC(15,3) NOT NULL DEFAULT 0,
  urgency TEXT DEFAULT 'normal',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.stores_indent_items TO authenticated;
GRANT ALL ON public.stores_indent_items TO service_role;
ALTER TABLE public.stores_indent_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sii read" ON public.stores_indent_items FOR SELECT TO authenticated USING (true);
CREATE POLICY "sii write" ON public.stores_indent_items FOR ALL TO authenticated
  USING (has_role(auth.uid(),'admin') OR has_role(auth.uid(),'super_admin') OR has_role(auth.uid(),'store_keeper') OR has_role(auth.uid(),'site_engineer') OR has_role(auth.uid(),'project_manager') OR has_role(auth.uid(),'purchase_manager'))
  WITH CHECK (has_role(auth.uid(),'admin') OR has_role(auth.uid(),'super_admin') OR has_role(auth.uid(),'store_keeper') OR has_role(auth.uid(),'site_engineer') OR has_role(auth.uid(),'project_manager') OR has_role(auth.uid(),'purchase_manager'));

-- Physical / cycle stock counts
CREATE TABLE public.stock_counts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  count_no TEXT NOT NULL,
  warehouse_id UUID,
  count_date DATE NOT NULL DEFAULT CURRENT_DATE,
  count_type TEXT NOT NULL DEFAULT 'cycle',
  status TEXT NOT NULL DEFAULT 'draft',
  counted_by UUID,
  approved_by UUID,
  approved_at TIMESTAMPTZ,
  remarks TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.stock_counts TO authenticated;
GRANT ALL ON public.stock_counts TO service_role;
ALTER TABLE public.stock_counts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sc read" ON public.stock_counts FOR SELECT TO authenticated USING (true);
CREATE POLICY "sc write" ON public.stock_counts FOR ALL TO authenticated
  USING (has_role(auth.uid(),'admin') OR has_role(auth.uid(),'super_admin') OR has_role(auth.uid(),'store_keeper') OR has_role(auth.uid(),'purchase_manager'))
  WITH CHECK (has_role(auth.uid(),'admin') OR has_role(auth.uid(),'super_admin') OR has_role(auth.uid(),'store_keeper') OR has_role(auth.uid(),'purchase_manager'));

CREATE TABLE public.stock_count_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  count_id UUID NOT NULL REFERENCES public.stock_counts(id) ON DELETE CASCADE,
  item_id UUID NOT NULL,
  system_qty NUMERIC(15,3) NOT NULL DEFAULT 0,
  counted_qty NUMERIC(15,3) NOT NULL DEFAULT 0,
  variance NUMERIC(15,3) GENERATED ALWAYS AS (counted_qty - system_qty) STORED,
  value_impact NUMERIC(15,2) NOT NULL DEFAULT 0,
  approved BOOLEAN NOT NULL DEFAULT false,
  remarks TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.stock_count_lines TO authenticated;
GRANT ALL ON public.stock_count_lines TO service_role;
ALTER TABLE public.stock_count_lines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "scl read" ON public.stock_count_lines FOR SELECT TO authenticated USING (true);
CREATE POLICY "scl write" ON public.stock_count_lines FOR ALL TO authenticated
  USING (has_role(auth.uid(),'admin') OR has_role(auth.uid(),'super_admin') OR has_role(auth.uid(),'store_keeper') OR has_role(auth.uid(),'purchase_manager'))
  WITH CHECK (has_role(auth.uid(),'admin') OR has_role(auth.uid(),'super_admin') OR has_role(auth.uid(),'store_keeper') OR has_role(auth.uid(),'purchase_manager'));

-- Batch / expiry
CREATE TABLE public.inventory_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id UUID NOT NULL,
  batch_no TEXT NOT NULL,
  mfg_date DATE,
  expiry_date DATE,
  qty NUMERIC(15,3) NOT NULL DEFAULT 0,
  warehouse_id UUID,
  remarks TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.inventory_batches TO authenticated;
GRANT ALL ON public.inventory_batches TO service_role;
ALTER TABLE public.inventory_batches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ib read" ON public.inventory_batches FOR SELECT TO authenticated USING (true);
CREATE POLICY "ib write" ON public.inventory_batches FOR ALL TO authenticated
  USING (has_role(auth.uid(),'admin') OR has_role(auth.uid(),'super_admin') OR has_role(auth.uid(),'store_keeper') OR has_role(auth.uid(),'purchase_manager'))
  WITH CHECK (has_role(auth.uid(),'admin') OR has_role(auth.uid(),'super_admin') OR has_role(auth.uid(),'store_keeper') OR has_role(auth.uid(),'purchase_manager'));

-- Equipment rentals (hire-in)
CREATE TABLE public.equipment_rentals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rental_no TEXT NOT NULL,
  vendor_id UUID,
  equipment_desc TEXT NOT NULL,
  category TEXT,
  project_id UUID,
  rate_per_day NUMERIC(15,2) NOT NULL DEFAULT 0,
  hire_from DATE NOT NULL,
  hire_to DATE,
  worked_days INT NOT NULL DEFAULT 0,
  idle_days INT NOT NULL DEFAULT 0,
  total_cost NUMERIC(15,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  remarks TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.equipment_rentals TO authenticated;
GRANT ALL ON public.equipment_rentals TO service_role;
ALTER TABLE public.equipment_rentals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "er read" ON public.equipment_rentals FOR SELECT TO authenticated USING (true);
CREATE POLICY "er write" ON public.equipment_rentals FOR ALL TO authenticated
  USING (has_role(auth.uid(),'admin') OR has_role(auth.uid(),'super_admin') OR has_role(auth.uid(),'project_manager') OR has_role(auth.uid(),'store_keeper') OR has_role(auth.uid(),'accounts'))
  WITH CHECK (has_role(auth.uid(),'admin') OR has_role(auth.uid(),'super_admin') OR has_role(auth.uid(),'project_manager') OR has_role(auth.uid(),'store_keeper') OR has_role(auth.uid(),'accounts'));

CREATE TABLE public.equipment_shift_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  equipment_id UUID,
  rental_id UUID REFERENCES public.equipment_rentals(id) ON DELETE SET NULL,
  log_date DATE NOT NULL DEFAULT CURRENT_DATE,
  shift TEXT NOT NULL DEFAULT 'day',
  hours_worked NUMERIC(5,2) NOT NULL DEFAULT 0,
  hours_idle NUMERIC(5,2) NOT NULL DEFAULT 0,
  operator TEXT,
  project_id UUID,
  remarks TEXT,
  logged_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.equipment_shift_logs TO authenticated;
GRANT ALL ON public.equipment_shift_logs TO service_role;
ALTER TABLE public.equipment_shift_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "esl read" ON public.equipment_shift_logs FOR SELECT TO authenticated USING (true);
CREATE POLICY "esl write" ON public.equipment_shift_logs FOR ALL TO authenticated
  USING (has_role(auth.uid(),'admin') OR has_role(auth.uid(),'super_admin') OR has_role(auth.uid(),'project_manager') OR has_role(auth.uid(),'site_engineer') OR has_role(auth.uid(),'store_keeper'))
  WITH CHECK (has_role(auth.uid(),'admin') OR has_role(auth.uid(),'super_admin') OR has_role(auth.uid(),'project_manager') OR has_role(auth.uid(),'site_engineer') OR has_role(auth.uid(),'store_keeper'));
