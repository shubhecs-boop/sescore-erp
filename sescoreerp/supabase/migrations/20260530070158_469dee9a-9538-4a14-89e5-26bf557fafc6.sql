
-- Expense Claims
CREATE TABLE public.expense_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  claim_no text,
  claim_date date NOT NULL DEFAULT CURRENT_DATE,
  category text NOT NULL,
  description text,
  amount numeric(14,2) NOT NULL DEFAULT 0,
  currency text DEFAULT 'INR',
  project_id uuid,
  receipt_url text,
  status text NOT NULL DEFAULT 'draft',
  approver_id uuid,
  approved_at timestamptz,
  paid_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.expense_claims TO authenticated;
GRANT ALL ON public.expense_claims TO service_role;
ALTER TABLE public.expense_claims ENABLE ROW LEVEL SECURITY;
CREATE POLICY "expense_claims read auth" ON public.expense_claims FOR SELECT TO authenticated USING (true);
CREATE POLICY "expense_claims write auth" ON public.expense_claims FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Travel Requests
CREATE TABLE public.travel_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  request_no text,
  from_location text,
  to_location text,
  from_date date,
  to_date date,
  purpose text,
  mode text,
  estimated_cost numeric(14,2) DEFAULT 0,
  advance_amount numeric(14,2) DEFAULT 0,
  settled_amount numeric(14,2) DEFAULT 0,
  status text NOT NULL DEFAULT 'draft',
  project_id uuid,
  approver_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.travel_requests TO authenticated;
GRANT ALL ON public.travel_requests TO service_role;
ALTER TABLE public.travel_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "travel_requests read auth" ON public.travel_requests FOR SELECT TO authenticated USING (true);
CREATE POLICY "travel_requests write auth" ON public.travel_requests FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Employee Loans
CREATE TABLE public.employee_loans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  loan_type text NOT NULL,
  principal numeric(14,2) NOT NULL,
  interest_rate numeric(5,2) DEFAULT 0,
  emi_amount numeric(14,2) NOT NULL,
  tenure_months int NOT NULL,
  start_month date,
  outstanding numeric(14,2) NOT NULL,
  status text NOT NULL DEFAULT 'active',
  reason text,
  approver_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.employee_loans TO authenticated;
GRANT ALL ON public.employee_loans TO service_role;
ALTER TABLE public.employee_loans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "employee_loans read auth" ON public.employee_loans FOR SELECT TO authenticated USING (true);
CREATE POLICY "employee_loans write auth" ON public.employee_loans FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Attendance Regularization
CREATE TABLE public.attendance_regularization (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  attendance_date date NOT NULL,
  request_type text NOT NULL,
  in_time time,
  out_time time,
  reason text,
  status text NOT NULL DEFAULT 'pending',
  approver_id uuid,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.attendance_regularization TO authenticated;
GRANT ALL ON public.attendance_regularization TO service_role;
ALTER TABLE public.attendance_regularization ENABLE ROW LEVEL SECURITY;
CREATE POLICY "att_reg read auth" ON public.attendance_regularization FOR SELECT TO authenticated USING (true);
CREATE POLICY "att_reg write auth" ON public.attendance_regularization FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Full & Final Settlement
CREATE TABLE public.fnf_settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  separation_date date NOT NULL,
  last_working_date date,
  reason text,
  gratuity numeric(14,2) DEFAULT 0,
  leave_encashment numeric(14,2) DEFAULT 0,
  notice_recovery numeric(14,2) DEFAULT 0,
  loan_recovery numeric(14,2) DEFAULT 0,
  pending_salary numeric(14,2) DEFAULT 0,
  bonus numeric(14,2) DEFAULT 0,
  other_payable numeric(14,2) DEFAULT 0,
  other_recovery numeric(14,2) DEFAULT 0,
  net_payable numeric(14,2) DEFAULT 0,
  status text NOT NULL DEFAULT 'draft',
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.fnf_settlements TO authenticated;
GRANT ALL ON public.fnf_settlements TO service_role;
ALTER TABLE public.fnf_settlements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fnf read auth" ON public.fnf_settlements FOR SELECT TO authenticated USING (true);
CREATE POLICY "fnf write auth" ON public.fnf_settlements FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Statutory Returns (PF/ESI/PT)
CREATE TABLE public.statutory_returns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  return_type text NOT NULL,
  period_month date NOT NULL,
  total_employees int DEFAULT 0,
  employee_contribution numeric(14,2) DEFAULT 0,
  employer_contribution numeric(14,2) DEFAULT 0,
  total_amount numeric(14,2) DEFAULT 0,
  challan_no text,
  challan_date date,
  filed_date date,
  status text NOT NULL DEFAULT 'draft',
  file_url text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.statutory_returns TO authenticated;
GRANT ALL ON public.statutory_returns TO service_role;
ALTER TABLE public.statutory_returns ENABLE ROW LEVEL SECURITY;
CREATE POLICY "stat ret read auth" ON public.statutory_returns FOR SELECT TO authenticated USING (true);
CREATE POLICY "stat ret write auth" ON public.statutory_returns FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- HR Helpdesk Tickets
CREATE TABLE public.hr_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_no text,
  raised_by uuid NOT NULL,
  category text NOT NULL,
  subject text NOT NULL,
  description text,
  priority text DEFAULT 'normal',
  status text NOT NULL DEFAULT 'open',
  assigned_to uuid,
  resolution text,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.hr_tickets TO authenticated;
GRANT ALL ON public.hr_tickets TO service_role;
ALTER TABLE public.hr_tickets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "hr_tickets read auth" ON public.hr_tickets FOR SELECT TO authenticated USING (true);
CREATE POLICY "hr_tickets write auth" ON public.hr_tickets FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Safety Induction
CREATE TABLE public.safety_inductions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  project_id uuid,
  induction_date date NOT NULL DEFAULT CURRENT_DATE,
  conducted_by text,
  topics_covered text,
  test_score numeric(5,2),
  valid_until date,
  certificate_url text,
  status text NOT NULL DEFAULT 'valid',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.safety_inductions TO authenticated;
GRANT ALL ON public.safety_inductions TO service_role;
ALTER TABLE public.safety_inductions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "saf ind read auth" ON public.safety_inductions FOR SELECT TO authenticated USING (true);
CREATE POLICY "saf ind write auth" ON public.safety_inductions FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- PPE Issuance
CREATE TABLE public.ppe_issuance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  ppe_item text NOT NULL,
  quantity int NOT NULL DEFAULT 1,
  issued_date date NOT NULL DEFAULT CURRENT_DATE,
  issued_by uuid,
  size text,
  next_due_date date,
  returned_date date,
  condition_on_return text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ppe_issuance TO authenticated;
GRANT ALL ON public.ppe_issuance TO service_role;
ALTER TABLE public.ppe_issuance ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ppe read auth" ON public.ppe_issuance FOR SELECT TO authenticated USING (true);
CREATE POLICY "ppe write auth" ON public.ppe_issuance FOR ALL TO authenticated USING (true) WITH CHECK (true);
