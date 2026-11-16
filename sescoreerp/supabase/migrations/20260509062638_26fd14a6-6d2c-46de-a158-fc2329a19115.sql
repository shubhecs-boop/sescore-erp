-- Chart of accounts
CREATE TYPE public.account_type AS ENUM ('asset','liability','equity','income','expense');

CREATE TABLE public.chart_of_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  type public.account_type NOT NULL,
  parent_id uuid REFERENCES public.chart_of_accounts(id) ON DELETE SET NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.journal_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_no text NOT NULL UNIQUE,
  entry_date date NOT NULL DEFAULT CURRENT_DATE,
  narration text,
  source text,            -- 'payroll' | 'po' | 'grn' | 'manual' | 'invoice'
  source_id uuid,
  status text NOT NULL DEFAULT 'posted', -- 'draft'|'posted'|'reversed'
  posted_by uuid REFERENCES auth.users(id),
  total_debit numeric(14,2) NOT NULL DEFAULT 0,
  total_credit numeric(14,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.journal_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id uuid NOT NULL REFERENCES public.journal_entries(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES public.chart_of_accounts(id) ON DELETE RESTRICT,
  debit numeric(14,2) NOT NULL DEFAULT 0,
  credit numeric(14,2) NOT NULL DEFAULT 0,
  narration text,
  CHECK (debit >= 0 AND credit >= 0),
  CHECK (NOT (debit > 0 AND credit > 0))
);
CREATE INDEX idx_jl_entry ON public.journal_lines(entry_id);
CREATE INDEX idx_jl_account ON public.journal_lines(account_id);
CREATE INDEX idx_je_date ON public.journal_entries(entry_date DESC);

ALTER TABLE public.chart_of_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journal_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journal_lines ENABLE ROW LEVEL SECURITY;

CREATE POLICY coa_read ON public.chart_of_accounts FOR SELECT TO authenticated USING (true);
CREATE POLICY coa_write ON public.chart_of_accounts FOR ALL TO authenticated
  USING (is_admin(auth.uid()) OR has_role(auth.uid(),'accounts'::app_role))
  WITH CHECK (is_admin(auth.uid()) OR has_role(auth.uid(),'accounts'::app_role));

CREATE POLICY je_read ON public.journal_entries FOR SELECT TO authenticated
  USING (is_admin(auth.uid()) OR has_role(auth.uid(),'accounts'::app_role) OR has_role(auth.uid(),'hr'::app_role));
CREATE POLICY je_write ON public.journal_entries FOR ALL TO authenticated
  USING (is_admin(auth.uid()) OR has_role(auth.uid(),'accounts'::app_role))
  WITH CHECK (is_admin(auth.uid()) OR has_role(auth.uid(),'accounts'::app_role));

CREATE POLICY jl_read ON public.journal_lines FOR SELECT TO authenticated
  USING (is_admin(auth.uid()) OR has_role(auth.uid(),'accounts'::app_role) OR has_role(auth.uid(),'hr'::app_role));
CREATE POLICY jl_write ON public.journal_lines FOR ALL TO authenticated
  USING (is_admin(auth.uid()) OR has_role(auth.uid(),'accounts'::app_role))
  WITH CHECK (is_admin(auth.uid()) OR has_role(auth.uid(),'accounts'::app_role));

CREATE TRIGGER coa_updated_at BEFORE UPDATE ON public.chart_of_accounts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Seed default chart of accounts (Indian SME baseline)
INSERT INTO public.chart_of_accounts (code, name, type) VALUES
  ('1000','Cash & Bank','asset'),
  ('1100','Trade Receivables','asset'),
  ('1200','Inventory','asset'),
  ('1500','Fixed Assets','asset'),
  ('2000','Trade Payables','liability'),
  ('2100','Statutory Payables (PF/ESI/PT/TDS)','liability'),
  ('2110','Salary Payable','liability'),
  ('2200','GST Payable','liability'),
  ('3000','Owner''s Capital','equity'),
  ('3100','Retained Earnings','equity'),
  ('4000','Project Revenue','income'),
  ('4100','Other Income','income'),
  ('5000','Materials & Procurement','expense'),
  ('5100','Salaries & Wages','expense'),
  ('5200','Statutory Employer Contribution','expense'),
  ('5300','Office Rent','expense'),
  ('5400','Utilities & Other Expenses','expense'),
  ('5500','Bank Charges','expense')
ON CONFLICT (code) DO NOTHING;

-- Tax declarations (per FY)
CREATE TABLE public.tax_declarations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  fy_start integer NOT NULL,
  regime text NOT NULL DEFAULT 'new', -- 'old'|'new'
  section_80c numeric(12,2) NOT NULL DEFAULT 0,
  section_80d numeric(12,2) NOT NULL DEFAULT 0,
  hra_rent_paid numeric(12,2) NOT NULL DEFAULT 0,
  home_loan_interest numeric(12,2) NOT NULL DEFAULT 0,
  other_deductions numeric(12,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'draft', -- 'draft'|'submitted'|'verified'
  submitted_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(employee_id, fy_start)
);

ALTER TABLE public.tax_declarations ENABLE ROW LEVEL SECURITY;

CREATE POLICY td_self_or_hr_read ON public.tax_declarations FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM employees e WHERE e.id = tax_declarations.employee_id AND e.user_id = auth.uid())
    OR is_admin(auth.uid()) OR has_role(auth.uid(),'hr'::app_role) OR has_role(auth.uid(),'accounts'::app_role)
  );
CREATE POLICY td_self_insert ON public.tax_declarations FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM employees e WHERE e.id = tax_declarations.employee_id AND e.user_id = auth.uid())
    OR is_admin(auth.uid()) OR has_role(auth.uid(),'hr'::app_role)
  );
CREATE POLICY td_self_update ON public.tax_declarations FOR UPDATE TO authenticated
  USING (
    (status = 'draft' AND EXISTS (SELECT 1 FROM employees e WHERE e.id = tax_declarations.employee_id AND e.user_id = auth.uid()))
    OR is_admin(auth.uid()) OR has_role(auth.uid(),'hr'::app_role)
  );
CREATE POLICY td_hr_delete ON public.tax_declarations FOR DELETE TO authenticated
  USING (is_admin(auth.uid()) OR has_role(auth.uid(),'hr'::app_role));

CREATE TRIGGER td_updated_at BEFORE UPDATE ON public.tax_declarations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Payroll components master
CREATE TABLE public.payroll_components (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  kind text NOT NULL, -- 'earning'|'deduction'|'reimbursement'
  calc_type text NOT NULL DEFAULT 'fixed', -- 'fixed'|'percent_of_basic'|'percent_of_gross'
  value numeric(12,2) NOT NULL DEFAULT 0,
  is_taxable boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.payroll_components ENABLE ROW LEVEL SECURITY;
CREATE POLICY pc_read ON public.payroll_components FOR SELECT TO authenticated USING (true);
CREATE POLICY pc_write ON public.payroll_components FOR ALL TO authenticated
  USING (is_admin(auth.uid()) OR has_role(auth.uid(),'hr'::app_role) OR has_role(auth.uid(),'accounts'::app_role))
  WITH CHECK (is_admin(auth.uid()) OR has_role(auth.uid(),'hr'::app_role) OR has_role(auth.uid(),'accounts'::app_role));

CREATE TRIGGER pc_updated_at BEFORE UPDATE ON public.payroll_components
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.payroll_components (name, kind, calc_type, value, is_taxable) VALUES
  ('Conveyance Allowance','earning','fixed',1600,true),
  ('Special Allowance','earning','percent_of_basic',20,true),
  ('Mobile Reimbursement','reimbursement','fixed',1000,false),
  ('Loan Recovery','deduction','fixed',0,false)
ON CONFLICT (name) DO NOTHING;