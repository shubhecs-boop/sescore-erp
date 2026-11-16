
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS company_id uuid REFERENCES public.companies(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS site_id    uuid REFERENCES public.sites(id)     ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_profiles_company_id ON public.profiles(company_id);
CREATE INDEX IF NOT EXISTS idx_profiles_site_id    ON public.profiles(site_id);

DO $$
DECLARE default_co uuid;
BEGIN
  SELECT id INTO default_co FROM public.companies ORDER BY created_at LIMIT 1;
  IF default_co IS NULL THEN
    INSERT INTO public.companies (id, name, code, is_active)
      VALUES (gen_random_uuid(), 'Default Company', 'DEFAULT', true)
      RETURNING id INTO default_co;
  END IF;
  UPDATE public.profiles SET company_id = default_co WHERE company_id IS NULL;
END $$;

CREATE OR REPLACE FUNCTION public.current_company_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT company_id FROM public.profiles WHERE id = auth.uid() $$;

CREATE OR REPLACE FUNCTION public.current_site_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT site_id FROM public.profiles WHERE id = auth.uid() $$;

CREATE OR REPLACE FUNCTION public.is_global_viewer()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role IN ('super_admin','director'))
$$;

CREATE OR REPLACE FUNCTION public.set_company_id_default()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NEW.company_id IS NULL THEN
    NEW.company_id := public.current_company_id();
  END IF;
  RETURN NEW;
END $$;

DO $$
DECLARE
  t text;
  r record;
  default_co uuid;
  tables text[] := ARRAY[
    'projects','employees','sites','vendors','clients','leads','tenders',
    'chart_of_accounts','warehouses','equipment','item_master','contracts',
    'quotations','gst_invoices','invoices','journal_entries','purchase_orders',
    'rfqs','work_orders','ra_bills','payroll_runs','bank_accounts','fixed_assets',
    'boqs','drawing_register','qa_ncrs','qa_inspections','hse_incidents',
    'expense_claims','assets','consultants','complaints','recruitment_jobs',
    'cashflow_entries','credit_debit_notes','party_advances','stores_indents',
    'purchase_indents','rate_contracts','vendor_invoices','sc_ra_bills',
    'sc_back_charges','daily_site_reports','rfis','snags','bbs_entries',
    'safety_inductions','hse_permits','hse_toolbox_talks','travel_requests',
    'fnf_settlements','employee_loans','hr_tickets','tender_portals'
  ];
BEGIN
  SELECT id INTO default_co FROM public.companies ORDER BY created_at LIMIT 1;
  FOREACH t IN ARRAY tables LOOP
    IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name=t) THEN
      CONTINUE;
    END IF;
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS company_id uuid REFERENCES public.companies(id) ON DELETE SET NULL', t);
    EXECUTE format('UPDATE public.%I SET company_id = %L WHERE company_id IS NULL', t, default_co);
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I(company_id)', 'idx_'||t||'_company_id', t);
    EXECUTE format('DROP TRIGGER IF EXISTS set_company_id_%I ON public.%I', t, t);
    EXECUTE format('CREATE TRIGGER set_company_id_%I BEFORE INSERT ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_company_id_default()', t, t);

    -- Drop pre-existing permissive SELECT policies (USING true)
    FOR r IN
      SELECT policyname FROM pg_policies
      WHERE schemaname='public' AND tablename=t AND cmd='SELECT'
        AND (qual = 'true' OR qual ILIKE '%true%')
    LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', r.policyname, t);
    END LOOP;

    EXECUTE format('DROP POLICY IF EXISTS company_scope_select ON public.%I', t);
    EXECUTE format('CREATE POLICY company_scope_select ON public.%I FOR SELECT TO authenticated USING (public.is_global_viewer() OR company_id = public.current_company_id())', t);
  END LOOP;
END $$;
