
-- Extend tds_entries to support TCS
ALTER TABLE public.tds_entries
  ADD COLUMN IF NOT EXISTS tax_type text NOT NULL DEFAULT 'tds' CHECK (tax_type IN ('tds','tcs')),
  ADD COLUMN IF NOT EXISTS project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL;

-- Relax read of tds_entries to all signed-in users (was restricted)
DROP POLICY IF EXISTS tds_r_priv ON public.tds_entries;
CREATE POLICY tds_r ON public.tds_entries FOR SELECT TO authenticated USING (true);

-- ============================================================
-- party_advances: customer & vendor advance ledger
-- ============================================================
CREATE TABLE IF NOT EXISTS public.party_advances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  party_type text NOT NULL CHECK (party_type IN ('customer','vendor')),
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  vendor_id uuid REFERENCES public.vendors(id) ON DELETE SET NULL,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  advance_date date NOT NULL DEFAULT CURRENT_DATE,
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  adjusted_amount numeric(14,2) NOT NULL DEFAULT 0,
  mode text NOT NULL DEFAULT 'bank' CHECK (mode IN ('bank','cash','upi','cheque','neft','rtgs','imps','card','other')),
  bank_account_id uuid REFERENCES public.bank_accounts(id) ON DELETE SET NULL,
  reference text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','partially_adjusted','fully_adjusted','refunded','cancelled')),
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.party_advances ENABLE ROW LEVEL SECURITY;
CREATE POLICY pa_r ON public.party_advances FOR SELECT TO authenticated USING (true);
CREATE POLICY pa_w ON public.party_advances TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'accounts'::app_role]))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'accounts'::app_role]));
CREATE INDEX IF NOT EXISTS idx_pa_client ON public.party_advances(client_id);
CREATE INDEX IF NOT EXISTS idx_pa_vendor ON public.party_advances(vendor_id);
CREATE INDEX IF NOT EXISTS idx_pa_project ON public.party_advances(project_id);

-- ============================================================
-- project_budgets: per-project line-item budgets
-- ============================================================
CREATE TABLE IF NOT EXISTS public.project_budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category IN ('material','labour','equipment','overhead','subcontract','other')),
  line_item text NOT NULL,
  budget_amount numeric(14,2) NOT NULL DEFAULT 0,
  period_from date,
  period_to date,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.project_budgets ENABLE ROW LEVEL SECURITY;
CREATE POLICY pb_r ON public.project_budgets FOR SELECT TO authenticated USING (true);
CREATE POLICY pb_w ON public.project_budgets TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'accounts'::app_role,'project_manager'::app_role]))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'accounts'::app_role,'project_manager'::app_role]));
CREATE INDEX IF NOT EXISTS idx_pb_project ON public.project_budgets(project_id);

-- ============================================================
-- accounting_periods: monthly period close
-- ============================================================
CREATE TABLE IF NOT EXISTS public.accounting_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_year int NOT NULL CHECK (period_year BETWEEN 2000 AND 2100),
  period_month int NOT NULL CHECK (period_month BETWEEN 1 AND 12),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','soft_closed','closed')),
  closed_at timestamptz,
  closed_by uuid,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (period_year, period_month)
);
ALTER TABLE public.accounting_periods ENABLE ROW LEVEL SECURITY;
CREATE POLICY ap_r ON public.accounting_periods FOR SELECT TO authenticated USING (true);
CREATE POLICY ap_w ON public.accounting_periods TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'accounts'::app_role]))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'accounts'::app_role]));

-- Helper function: is the period of a given date locked?
CREATE OR REPLACE FUNCTION public.is_period_locked(p_date date)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT status = 'closed' FROM public.accounting_periods
       WHERE period_year = EXTRACT(YEAR FROM p_date)::int
         AND period_month = EXTRACT(MONTH FROM p_date)::int
       LIMIT 1),
    false
  );
$$;
