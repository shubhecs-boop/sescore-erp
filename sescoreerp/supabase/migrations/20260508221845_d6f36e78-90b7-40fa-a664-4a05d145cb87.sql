
-- Tender enhancements
CREATE TABLE public.tender_eligibility_items (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tender_id uuid NOT NULL REFERENCES public.tenders(id) ON DELETE CASCADE, criterion text NOT NULL, category text, required boolean DEFAULT true, status text DEFAULT 'pending', evidence_url text, notes text, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
ALTER TABLE public.tender_eligibility_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tei_r" ON public.tender_eligibility_items FOR SELECT TO authenticated USING (true);
CREATE POLICY "tei_w" ON public.tender_eligibility_items FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','tender_manager']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','tender_manager']::app_role[]));
CREATE TRIGGER trg_tei BEFORE UPDATE ON public.tender_eligibility_items FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.tender_pre_bid_meetings (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tender_id uuid NOT NULL REFERENCES public.tenders(id) ON DELETE CASCADE, meeting_at timestamptz NOT NULL, venue text, attended boolean DEFAULT false, attendees text, minutes text, created_at timestamptz DEFAULT now());
ALTER TABLE public.tender_pre_bid_meetings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pbm_r" ON public.tender_pre_bid_meetings FOR SELECT TO authenticated USING (true);
CREATE POLICY "pbm_w" ON public.tender_pre_bid_meetings FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','tender_manager']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','tender_manager']::app_role[]));

CREATE TABLE public.tender_bid_workflow_steps (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tender_id uuid NOT NULL REFERENCES public.tenders(id) ON DELETE CASCADE, step_name text NOT NULL, sort_order int NOT NULL DEFAULT 0, status text DEFAULT 'pending', assigned_to uuid REFERENCES auth.users(id), due_at timestamptz, completed_at timestamptz, notes text, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
ALTER TABLE public.tender_bid_workflow_steps ENABLE ROW LEVEL SECURITY;
CREATE POLICY "bws_r" ON public.tender_bid_workflow_steps FOR SELECT TO authenticated USING (true);
CREATE POLICY "bws_w" ON public.tender_bid_workflow_steps FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','tender_manager']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','tender_manager']::app_role[]));
CREATE TRIGGER trg_bws BEFORE UPDATE ON public.tender_bid_workflow_steps FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.tenders ADD COLUMN IF NOT EXISTS win_probability numeric(5,2);
ALTER TABLE public.tenders ADD COLUMN IF NOT EXISTS win_score_breakdown jsonb;

-- BOQ engine
CREATE TABLE public.item_master (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text UNIQUE NOT NULL, name text NOT NULL, category text, uom text DEFAULT 'Nos', hsn_sac text, gst_rate numeric(5,2) DEFAULT 18, default_rate numeric(14,2) DEFAULT 0, description text, is_active boolean DEFAULT true, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
ALTER TABLE public.item_master ENABLE ROW LEVEL SECURITY;
CREATE POLICY "im_r" ON public.item_master FOR SELECT TO authenticated USING (true);
CREATE POLICY "im_w" ON public.item_master FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','tender_manager','purchase_manager']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','tender_manager','purchase_manager']::app_role[]));
CREATE TRIGGER trg_im BEFORE UPDATE ON public.item_master FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.item_rate_history (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), item_id uuid NOT NULL REFERENCES public.item_master(id) ON DELETE CASCADE, rate numeric(14,2) NOT NULL, source text, vendor_id uuid REFERENCES public.vendors(id), effective_from date DEFAULT CURRENT_DATE, notes text, created_at timestamptz DEFAULT now());
ALTER TABLE public.item_rate_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "irh_r" ON public.item_rate_history FOR SELECT TO authenticated USING (true);
CREATE POLICY "irh_w" ON public.item_rate_history FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','tender_manager','purchase_manager']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','tender_manager','purchase_manager']::app_role[]));

CREATE TABLE public.labour_rates (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), trade text NOT NULL, rate_per_day numeric(10,2) NOT NULL, region text, effective_from date DEFAULT CURRENT_DATE, created_at timestamptz DEFAULT now());
ALTER TABLE public.labour_rates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "lr_r" ON public.labour_rates FOR SELECT TO authenticated USING (true);
CREATE POLICY "lr_w" ON public.labour_rates FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','tender_manager','purchase_manager']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','tender_manager','purchase_manager']::app_role[]));

CREATE TABLE public.boq_versions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), boq_id uuid NOT NULL REFERENCES public.boqs(id) ON DELETE CASCADE, version int NOT NULL, snapshot jsonb, created_by uuid REFERENCES auth.users(id), notes text, created_at timestamptz DEFAULT now());
ALTER TABLE public.boq_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "bv_r" ON public.boq_versions FOR SELECT TO authenticated USING (true);
CREATE POLICY "bv_w" ON public.boq_versions FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','tender_manager']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','tender_manager']::app_role[]));

CREATE TABLE public.cost_sheets (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), boq_id uuid NOT NULL REFERENCES public.boqs(id) ON DELETE CASCADE, material_cost numeric(14,2) DEFAULT 0, labour_cost numeric(14,2) DEFAULT 0, freight_cost numeric(14,2) DEFAULT 0, overhead_pct numeric(5,2) DEFAULT 8, margin_pct numeric(5,2) DEFAULT 15, gst_pct numeric(5,2) DEFAULT 18, total_quote numeric(14,2), notes text, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
ALTER TABLE public.cost_sheets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "cs_r" ON public.cost_sheets FOR SELECT TO authenticated USING (true);
CREATE POLICY "cs_w" ON public.cost_sheets FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','tender_manager']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','tender_manager']::app_role[]));
CREATE TRIGGER trg_cs BEFORE UPDATE ON public.cost_sheets FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Procurement
CREATE TABLE public.vendor_kyc_docs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), vendor_id uuid NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE, doc_type text NOT NULL, doc_url text, expires_on date, verified boolean DEFAULT false, created_at timestamptz DEFAULT now());
ALTER TABLE public.vendor_kyc_docs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "vkd_r" ON public.vendor_kyc_docs FOR SELECT TO authenticated USING (true);
CREATE POLICY "vkd_w" ON public.vendor_kyc_docs FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','purchase_manager']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','purchase_manager']::app_role[]));

CREATE TABLE public.vendor_oem_auth (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), vendor_id uuid NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE, oem_brand text NOT NULL, authorized boolean DEFAULT false, certificate_url text, expires_on date, created_at timestamptz DEFAULT now());
ALTER TABLE public.vendor_oem_auth ENABLE ROW LEVEL SECURITY;
CREATE POLICY "voem_r" ON public.vendor_oem_auth FOR SELECT TO authenticated USING (true);
CREATE POLICY "voem_w" ON public.vendor_oem_auth FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','purchase_manager']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','purchase_manager']::app_role[]));

CREATE TABLE public.rfqs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), rfq_no text UNIQUE NOT NULL, project_id uuid REFERENCES public.projects(id), status text DEFAULT 'draft', due_at timestamptz, notes text, created_by uuid REFERENCES auth.users(id), created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
ALTER TABLE public.rfqs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "rfq_r" ON public.rfqs FOR SELECT TO authenticated USING (true);
CREATE POLICY "rfq_w" ON public.rfqs FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','purchase_manager']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','purchase_manager']::app_role[]));
CREATE TRIGGER trg_rfq BEFORE UPDATE ON public.rfqs FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.rfq_lines (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), rfq_id uuid NOT NULL REFERENCES public.rfqs(id) ON DELETE CASCADE, item_id uuid REFERENCES public.item_master(id), description text, qty numeric(14,3) NOT NULL, uom text, created_at timestamptz DEFAULT now());
ALTER TABLE public.rfq_lines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "rfql_r" ON public.rfq_lines FOR SELECT TO authenticated USING (true);
CREATE POLICY "rfql_w" ON public.rfq_lines FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','purchase_manager']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','purchase_manager']::app_role[]));

CREATE TABLE public.rfq_responses (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), rfq_id uuid NOT NULL REFERENCES public.rfqs(id) ON DELETE CASCADE, vendor_id uuid NOT NULL REFERENCES public.vendors(id), rate numeric(14,2), delivery_days int, payment_terms text, notes text, created_at timestamptz DEFAULT now());
ALTER TABLE public.rfq_responses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "rfqr_r" ON public.rfq_responses FOR SELECT TO authenticated USING (true);
CREATE POLICY "rfqr_w" ON public.rfq_responses FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','purchase_manager']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','purchase_manager']::app_role[]));

CREATE TABLE public.purchase_indents (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), indent_no text UNIQUE NOT NULL, project_id uuid REFERENCES public.projects(id), raised_by uuid REFERENCES auth.users(id), status text DEFAULT 'pending', notes text, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
ALTER TABLE public.purchase_indents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pi_r" ON public.purchase_indents FOR SELECT TO authenticated USING (true);
CREATE POLICY "pi_w" ON public.purchase_indents FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','purchase_manager','project_manager']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','purchase_manager','project_manager']::app_role[]));
CREATE TRIGGER trg_pi BEFORE UPDATE ON public.purchase_indents FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.grns (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), grn_no text UNIQUE NOT NULL, po_id uuid REFERENCES public.purchase_orders(id), received_at timestamptz DEFAULT now(), received_by uuid REFERENCES auth.users(id), status text DEFAULT 'pending_qc', notes text, created_at timestamptz DEFAULT now());
ALTER TABLE public.grns ENABLE ROW LEVEL SECURITY;
CREATE POLICY "grn_r" ON public.grns FOR SELECT TO authenticated USING (true);
CREATE POLICY "grn_w" ON public.grns FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','purchase_manager','store_keeper']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','purchase_manager','store_keeper']::app_role[]));

CREATE TABLE public.grn_lines (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), grn_id uuid NOT NULL REFERENCES public.grns(id) ON DELETE CASCADE, item_id uuid REFERENCES public.item_master(id), qty_received numeric(14,3) NOT NULL, qty_accepted numeric(14,3), rate numeric(14,2), remarks text);
ALTER TABLE public.grn_lines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "grnl_r" ON public.grn_lines FOR SELECT TO authenticated USING (true);
CREATE POLICY "grnl_w" ON public.grn_lines FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','purchase_manager','store_keeper']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','purchase_manager','store_keeper']::app_role[]));

CREATE TABLE public.vendor_payments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), vendor_id uuid NOT NULL REFERENCES public.vendors(id), po_id uuid REFERENCES public.purchase_orders(id), amount numeric(14,2) NOT NULL, paid_on date, reference text, notes text, created_at timestamptz DEFAULT now());
ALTER TABLE public.vendor_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "vp_r" ON public.vendor_payments FOR SELECT TO authenticated USING (true);
CREATE POLICY "vp_w" ON public.vendor_payments FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts']::app_role[]));

-- Project execution
CREATE TABLE public.work_orders (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), wo_no text UNIQUE NOT NULL, project_id uuid NOT NULL REFERENCES public.projects(id), scope text, contractor text, start_date date, end_date date, value numeric(14,2), status text DEFAULT 'draft', created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
ALTER TABLE public.work_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "wo_r" ON public.work_orders FOR SELECT TO authenticated USING (true);
CREATE POLICY "wo_w" ON public.work_orders FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager']::app_role[]));
CREATE TRIGGER trg_wo BEFORE UPDATE ON public.work_orders FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.dpr_entries (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project_id uuid NOT NULL REFERENCES public.projects(id), report_date date NOT NULL DEFAULT CURRENT_DATE, reported_by uuid REFERENCES auth.users(id), manpower int DEFAULT 0, weather text, progress_pct numeric(5,2), activities text, issues text, photos jsonb, created_at timestamptz DEFAULT now());
ALTER TABLE public.dpr_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "dpr_r" ON public.dpr_entries FOR SELECT TO authenticated USING (true);
CREATE POLICY "dpr_w" ON public.dpr_entries FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','site_engineer','employee']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','site_engineer','employee']::app_role[]));

CREATE TABLE public.material_consumption (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project_id uuid NOT NULL REFERENCES public.projects(id), item_id uuid REFERENCES public.item_master(id), qty numeric(14,3) NOT NULL, used_on date DEFAULT CURRENT_DATE, recorded_by uuid REFERENCES auth.users(id), notes text, created_at timestamptz DEFAULT now());
ALTER TABLE public.material_consumption ENABLE ROW LEVEL SECURITY;
CREATE POLICY "mc_r" ON public.material_consumption FOR SELECT TO authenticated USING (true);
CREATE POLICY "mc_w" ON public.material_consumption FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','site_engineer','store_keeper']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','site_engineer','store_keeper']::app_role[]));

CREATE TABLE public.snags (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project_id uuid NOT NULL REFERENCES public.projects(id), title text NOT NULL, description text, severity text DEFAULT 'medium', status text DEFAULT 'open', raised_by uuid REFERENCES auth.users(id), assigned_to uuid REFERENCES auth.users(id), photo_url text, location_lat numeric(10,7), location_lng numeric(10,7), closed_at timestamptz, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
ALTER TABLE public.snags ENABLE ROW LEVEL SECURITY;
CREATE POLICY "snag_r" ON public.snags FOR SELECT TO authenticated USING (true);
CREATE POLICY "snag_w" ON public.snags FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','site_engineer','employee']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','site_engineer','employee']::app_role[]));
CREATE TRIGGER trg_snag BEFORE UPDATE ON public.snags FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.rfis (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project_id uuid NOT NULL REFERENCES public.projects(id), rfi_no text, subject text NOT NULL, body text, raised_by uuid REFERENCES auth.users(id), status text DEFAULT 'open', response text, responded_at timestamptz, created_at timestamptz DEFAULT now());
ALTER TABLE public.rfis ENABLE ROW LEVEL SECURITY;
CREATE POLICY "rfi_r" ON public.rfis FOR SELECT TO authenticated USING (true);
CREATE POLICY "rfi_w" ON public.rfis FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','site_engineer']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','site_engineer']::app_role[]));

-- Inventory
CREATE TABLE public.warehouses (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text UNIQUE NOT NULL, name text NOT NULL, location text, in_charge uuid REFERENCES auth.users(id), is_active boolean DEFAULT true, created_at timestamptz DEFAULT now());
ALTER TABLE public.warehouses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "wh_r" ON public.warehouses FOR SELECT TO authenticated USING (true);
CREATE POLICY "wh_w" ON public.warehouses FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','store_keeper']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','store_keeper']::app_role[]));

CREATE TABLE public.inventory_stock (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), warehouse_id uuid NOT NULL REFERENCES public.warehouses(id), item_id uuid NOT NULL REFERENCES public.item_master(id), qty numeric(14,3) NOT NULL DEFAULT 0, reserved_qty numeric(14,3) DEFAULT 0, updated_at timestamptz DEFAULT now(), UNIQUE(warehouse_id, item_id));
ALTER TABLE public.inventory_stock ENABLE ROW LEVEL SECURITY;
CREATE POLICY "is_r" ON public.inventory_stock FOR SELECT TO authenticated USING (true);
CREATE POLICY "is_w" ON public.inventory_stock FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','store_keeper']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','store_keeper']::app_role[]));
CREATE TRIGGER trg_is BEFORE UPDATE ON public.inventory_stock FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.item_serials (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), item_id uuid NOT NULL REFERENCES public.item_master(id), serial_no text NOT NULL, mac_address text, warehouse_id uuid REFERENCES public.warehouses(id), project_id uuid REFERENCES public.projects(id), status text DEFAULT 'in_stock', warranty_expires date, created_at timestamptz DEFAULT now(), UNIQUE(item_id, serial_no));
ALTER TABLE public.item_serials ENABLE ROW LEVEL SECURITY;
CREATE POLICY "iser_r" ON public.item_serials FOR SELECT TO authenticated USING (true);
CREATE POLICY "iser_w" ON public.item_serials FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','store_keeper','project_manager']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','store_keeper','project_manager']::app_role[]));

CREATE TABLE public.stock_movements (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), item_id uuid NOT NULL REFERENCES public.item_master(id), from_warehouse uuid REFERENCES public.warehouses(id), to_warehouse uuid REFERENCES public.warehouses(id), qty numeric(14,3) NOT NULL, movement_type text, reference text, moved_by uuid REFERENCES auth.users(id), moved_at timestamptz DEFAULT now());
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sm_r" ON public.stock_movements FOR SELECT TO authenticated USING (true);
CREATE POLICY "sm_w" ON public.stock_movements FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','store_keeper']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','store_keeper']::app_role[]));

-- Finance
CREATE TABLE public.gst_invoices (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), invoice_no text UNIQUE NOT NULL, project_id uuid REFERENCES public.projects(id), client_id uuid REFERENCES public.clients(id), invoice_date date DEFAULT CURRENT_DATE, basic_amount numeric(14,2) NOT NULL, cgst numeric(14,2) DEFAULT 0, sgst numeric(14,2) DEFAULT 0, igst numeric(14,2) DEFAULT 0, total numeric(14,2), status text DEFAULT 'draft', e_invoice_irn text, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
ALTER TABLE public.gst_invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "gi_r" ON public.gst_invoices FOR SELECT TO authenticated USING (true);
CREATE POLICY "gi_w" ON public.gst_invoices FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts']::app_role[]));
CREATE TRIGGER trg_gi BEFORE UPDATE ON public.gst_invoices FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.tds_entries (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), party_name text NOT NULL, pan text, section text, amount numeric(14,2) NOT NULL, tds_amount numeric(14,2) NOT NULL, txn_date date DEFAULT CURRENT_DATE, challan_no text, notes text, created_at timestamptz DEFAULT now());
ALTER TABLE public.tds_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tds_r" ON public.tds_entries FOR SELECT TO authenticated USING (true);
CREATE POLICY "tds_w" ON public.tds_entries FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts']::app_role[]));

CREATE TABLE public.ra_bills (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bill_no text NOT NULL, project_id uuid NOT NULL REFERENCES public.projects(id), bill_date date DEFAULT CURRENT_DATE, amount numeric(14,2) NOT NULL, retention_pct numeric(5,2) DEFAULT 5, retention_amount numeric(14,2), status text DEFAULT 'submitted', created_at timestamptz DEFAULT now());
ALTER TABLE public.ra_bills ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ra_r" ON public.ra_bills FOR SELECT TO authenticated USING (true);
CREATE POLICY "ra_w" ON public.ra_bills FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts','project_manager']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts','project_manager']::app_role[]));

CREATE TABLE public.cashflow_entries (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), entry_date date NOT NULL, category text NOT NULL, inflow numeric(14,2) DEFAULT 0, outflow numeric(14,2) DEFAULT 0, description text, project_id uuid REFERENCES public.projects(id), created_at timestamptz DEFAULT now());
ALTER TABLE public.cashflow_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "cf_r" ON public.cashflow_entries FOR SELECT TO authenticated USING (true);
CREATE POLICY "cf_w" ON public.cashflow_entries FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts']::app_role[]));

-- CRM + DMS
CREATE TABLE public.leads (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company text NOT NULL, contact_name text, email text, phone text, source text, est_value numeric(14,2), stage text DEFAULT 'new', owner uuid REFERENCES auth.users(id), next_followup date, notes text, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "leads_r" ON public.leads FOR SELECT TO authenticated USING (true);
CREATE POLICY "leads_w" ON public.leads FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','tender_manager']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','tender_manager']::app_role[]));
CREATE TRIGGER trg_leads BEFORE UPDATE ON public.leads FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.consultants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, firm text, email text, phone text, specialty text, notes text, created_at timestamptz DEFAULT now());
ALTER TABLE public.consultants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "cons_r" ON public.consultants FOR SELECT TO authenticated USING (true);
CREATE POLICY "cons_w" ON public.consultants FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','tender_manager']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','tender_manager']::app_role[]));

CREATE TABLE public.oems (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), brand text UNIQUE NOT NULL, category text, contact_name text, email text, phone text, notes text, created_at timestamptz DEFAULT now());
ALTER TABLE public.oems ENABLE ROW LEVEL SECURITY;
CREATE POLICY "oems_r" ON public.oems FOR SELECT TO authenticated USING (true);
CREATE POLICY "oems_w" ON public.oems FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','purchase_manager','tender_manager']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','purchase_manager','tender_manager']::app_role[]));

CREATE TABLE public.interactions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), entity_type text NOT NULL, entity_id uuid NOT NULL, channel text, summary text NOT NULL, occurred_at timestamptz DEFAULT now(), recorded_by uuid REFERENCES auth.users(id), created_at timestamptz DEFAULT now());
ALTER TABLE public.interactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "int_r" ON public.interactions FOR SELECT TO authenticated USING (true);
CREATE POLICY "int_w" ON public.interactions FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','tender_manager','project_manager']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','tender_manager','project_manager']::app_role[]));

CREATE TABLE public.complaints (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), client_id uuid REFERENCES public.clients(id), project_id uuid REFERENCES public.projects(id), subject text NOT NULL, description text, severity text DEFAULT 'medium', status text DEFAULT 'open', raised_at timestamptz DEFAULT now(), resolved_at timestamptz, created_at timestamptz DEFAULT now());
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
CREATE POLICY "comp_r" ON public.complaints FOR SELECT TO authenticated USING (true);
CREATE POLICY "comp_w" ON public.complaints FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager']::app_role[]));

CREATE TABLE public.doc_versions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), document_id uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE, version int NOT NULL, file_url text NOT NULL, uploaded_by uuid REFERENCES auth.users(id), notes text, created_at timestamptz DEFAULT now());
ALTER TABLE public.doc_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "dv_r" ON public.doc_versions FOR SELECT TO authenticated USING (true);
CREATE POLICY "dv_w" ON public.doc_versions FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','tender_manager','accounts']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','tender_manager','accounts']::app_role[]));

-- Approval engine
CREATE TABLE public.approval_workflows (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text UNIQUE NOT NULL, entity_type text NOT NULL, is_active boolean DEFAULT true, created_at timestamptz DEFAULT now());
ALTER TABLE public.approval_workflows ENABLE ROW LEVEL SECURITY;
CREATE POLICY "aw_r" ON public.approval_workflows FOR SELECT TO authenticated USING (true);
CREATE POLICY "aw_w" ON public.approval_workflows FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

CREATE TABLE public.approval_steps (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workflow_id uuid NOT NULL REFERENCES public.approval_workflows(id) ON DELETE CASCADE, step_no int NOT NULL, approver_role app_role NOT NULL, threshold_amount numeric(14,2), is_optional boolean DEFAULT false);
ALTER TABLE public.approval_steps ENABLE ROW LEVEL SECURITY;
CREATE POLICY "as_r" ON public.approval_steps FOR SELECT TO authenticated USING (true);
CREATE POLICY "as_w" ON public.approval_steps FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

CREATE TABLE public.approval_requests (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workflow_id uuid NOT NULL REFERENCES public.approval_workflows(id), entity_type text NOT NULL, entity_id uuid NOT NULL, amount numeric(14,2), current_step int DEFAULT 1, status text DEFAULT 'pending', raised_by uuid REFERENCES auth.users(id), raised_at timestamptz DEFAULT now(), completed_at timestamptz);
ALTER TABLE public.approval_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ar_r" ON public.approval_requests FOR SELECT TO authenticated USING (true);
CREATE POLICY "ar_w" ON public.approval_requests FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE public.approval_actions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), request_id uuid NOT NULL REFERENCES public.approval_requests(id) ON DELETE CASCADE, step_no int NOT NULL, acted_by uuid REFERENCES auth.users(id), action text NOT NULL, comment text, acted_at timestamptz DEFAULT now());
ALTER TABLE public.approval_actions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "aa_r" ON public.approval_actions FOR SELECT TO authenticated USING (true);
CREATE POLICY "aa_w" ON public.approval_actions FOR ALL TO authenticated USING (true) WITH CHECK (true);
