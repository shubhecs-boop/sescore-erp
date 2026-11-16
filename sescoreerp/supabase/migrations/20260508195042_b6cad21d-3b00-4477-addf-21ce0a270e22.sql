
-- =========================================================
-- ENUMS
-- =========================================================
CREATE TYPE public.app_role AS ENUM (
  'super_admin','admin','director','tender_manager','project_manager',
  'purchase_manager','accounts','hr','store_keeper','site_engineer','employee'
);

CREATE TYPE public.attendance_status AS ENUM ('present','absent','half_day','leave','holiday','weekoff','late');
CREATE TYPE public.leave_status AS ENUM ('pending','approved','rejected','cancelled');
CREATE TYPE public.leave_type AS ENUM ('casual','sick','earned','unpaid','comp_off','maternity','paternity');
CREATE TYPE public.tender_status AS ENUM ('identified','in_review','bid_prep','submitted','won','lost','dropped');
CREATE TYPE public.po_status AS ENUM ('draft','approved','sent','partial','received','closed','cancelled');
CREATE TYPE public.project_status AS ENUM ('planning','active','on_hold','completed','closed');
CREATE TYPE public.invoice_status AS ENUM ('draft','sent','paid','overdue','cancelled');
CREATE TYPE public.payroll_status AS ENUM ('draft','processing','approved','paid');
CREATE TYPE public.employment_status AS ENUM ('active','probation','notice','exited','suspended');

-- =========================================================
-- PROFILES + ROLES
-- =========================================================
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  full_name TEXT,
  phone TEXT,
  avatar_url TEXT,
  employee_code TEXT UNIQUE,
  designation TEXT,
  department TEXT,
  status TEXT DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, role)
);

-- security definer to break RLS recursion
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=_role)
$$;

CREATE OR REPLACE FUNCTION public.has_any_role(_user_id UUID, _roles public.app_role[])
RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role = ANY(_roles))
$$;

CREATE OR REPLACE FUNCTION public.is_admin(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role IN ('super_admin','admin'))
$$;

-- handle new user trigger
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (NEW.id, NEW.email, COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email,'@',1)));
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'employee');
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- =========================================================
-- AUDIT LOG
-- =========================================================
CREATE TABLE public.audit_log (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id),
  action TEXT NOT NULL,
  table_name TEXT,
  record_id TEXT,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =========================================================
-- HRMS
-- =========================================================
CREATE TABLE public.employees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  employee_code TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  designation TEXT,
  department TEXT,
  date_of_joining DATE,
  date_of_birth DATE,
  gender TEXT,
  reporting_manager_id UUID REFERENCES public.employees(id),
  employment_status public.employment_status NOT NULL DEFAULT 'active',
  ctc_annual NUMERIC(14,2) DEFAULT 0,
  basic_monthly NUMERIC(12,2) DEFAULT 0,
  hra_monthly NUMERIC(12,2) DEFAULT 0,
  allowances_monthly NUMERIC(12,2) DEFAULT 0,
  bank_name TEXT,
  bank_account TEXT,
  ifsc TEXT,
  pan TEXT,
  aadhaar TEXT,
  pf_number TEXT,
  esi_number TEXT,
  address TEXT,
  emergency_contact TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  check_in TIMESTAMPTZ,
  check_out TIMESTAMPTZ,
  check_in_lat DOUBLE PRECISION,
  check_in_lng DOUBLE PRECISION,
  check_out_lat DOUBLE PRECISION,
  check_out_lng DOUBLE PRECISION,
  check_in_address TEXT,
  selfie_url TEXT,
  site_id UUID,
  status public.attendance_status NOT NULL DEFAULT 'present',
  total_hours NUMERIC(5,2),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(employee_id, attendance_date)
);
CREATE INDEX idx_attendance_emp_date ON public.attendance(employee_id, attendance_date DESC);

CREATE TABLE public.employee_locations (
  id BIGSERIAL PRIMARY KEY,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  accuracy NUMERIC(8,2),
  battery INT,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_emp_loc_recent ON public.employee_locations(employee_id, recorded_at DESC);

CREATE TABLE public.leave_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  leave_type public.leave_type NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  total_days NUMERIC(4,1) NOT NULL,
  reason TEXT,
  status public.leave_status NOT NULL DEFAULT 'pending',
  approver_id UUID REFERENCES public.employees(id),
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.payroll_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period_month INT NOT NULL,
  period_year INT NOT NULL,
  status public.payroll_status NOT NULL DEFAULT 'draft',
  total_gross NUMERIC(14,2) DEFAULT 0,
  total_deductions NUMERIC(14,2) DEFAULT 0,
  total_net NUMERIC(14,2) DEFAULT 0,
  processed_by UUID REFERENCES auth.users(id),
  approved_by UUID REFERENCES auth.users(id),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(period_month, period_year)
);

CREATE TABLE public.payslips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payroll_run_id UUID NOT NULL REFERENCES public.payroll_runs(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  days_worked NUMERIC(5,1) DEFAULT 0,
  days_leave NUMERIC(5,1) DEFAULT 0,
  days_absent NUMERIC(5,1) DEFAULT 0,
  basic NUMERIC(12,2) DEFAULT 0,
  hra NUMERIC(12,2) DEFAULT 0,
  allowances NUMERIC(12,2) DEFAULT 0,
  overtime NUMERIC(12,2) DEFAULT 0,
  reimbursements NUMERIC(12,2) DEFAULT 0,
  gross NUMERIC(12,2) DEFAULT 0,
  pf NUMERIC(12,2) DEFAULT 0,
  esi NUMERIC(12,2) DEFAULT 0,
  pt NUMERIC(12,2) DEFAULT 0,
  tds NUMERIC(12,2) DEFAULT 0,
  other_deductions NUMERIC(12,2) DEFAULT 0,
  total_deductions NUMERIC(12,2) DEFAULT 0,
  net_pay NUMERIC(12,2) DEFAULT 0,
  ai_explanation TEXT,
  ai_anomaly_flag BOOLEAN DEFAULT false,
  ai_anomaly_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.appraisals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  cycle_label TEXT NOT NULL,
  kpi_data JSONB,
  manager_rating NUMERIC(3,1),
  ai_suggested_rating NUMERIC(3,1),
  ai_suggested_increment_pct NUMERIC(5,2),
  ai_summary TEXT,
  final_rating NUMERIC(3,1),
  final_increment_pct NUMERIC(5,2),
  status TEXT DEFAULT 'draft',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =========================================================
-- SKELETON TABLES — other 9 modules
-- =========================================================
CREATE TABLE public.clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  contact_person TEXT,
  email TEXT,
  phone TEXT,
  address TEXT,
  gstin TEXT,
  client_type TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.tenders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tender_no TEXT UNIQUE,
  title TEXT NOT NULL,
  client_id UUID REFERENCES public.clients(id),
  source TEXT,
  estimated_value NUMERIC(16,2),
  emd_amount NUMERIC(14,2),
  emd_expiry DATE,
  publish_date DATE,
  pre_bid_date TIMESTAMPTZ,
  submission_deadline TIMESTAMPTZ,
  status public.tender_status NOT NULL DEFAULT 'identified',
  win_probability INT,
  notes TEXT,
  assigned_to UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.boqs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tender_id UUID REFERENCES public.tenders(id) ON DELETE CASCADE,
  version INT DEFAULT 1,
  title TEXT NOT NULL,
  total_cost NUMERIC(16,2) DEFAULT 0,
  margin_pct NUMERIC(6,2) DEFAULT 0,
  total_quoted NUMERIC(16,2) DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.boq_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  boq_id UUID NOT NULL REFERENCES public.boqs(id) ON DELETE CASCADE,
  sl_no INT,
  description TEXT NOT NULL,
  uom TEXT,
  quantity NUMERIC(14,3),
  unit_rate NUMERIC(14,2),
  amount NUMERIC(16,2),
  make TEXT
);

CREATE TABLE public.vendors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  contact_person TEXT,
  email TEXT,
  phone TEXT,
  address TEXT,
  gstin TEXT,
  category TEXT,
  approved BOOLEAN DEFAULT false,
  oem_for TEXT,
  rating NUMERIC(3,1),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.purchase_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  po_no TEXT UNIQUE,
  vendor_id UUID REFERENCES public.vendors(id),
  project_id UUID,
  po_date DATE DEFAULT CURRENT_DATE,
  delivery_date DATE,
  total_amount NUMERIC(16,2) DEFAULT 0,
  gst_amount NUMERIC(14,2) DEFAULT 0,
  grand_total NUMERIC(16,2) DEFAULT 0,
  status public.po_status NOT NULL DEFAULT 'draft',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_code TEXT UNIQUE,
  name TEXT NOT NULL,
  client_id UUID REFERENCES public.clients(id),
  tender_id UUID REFERENCES public.tenders(id),
  start_date DATE,
  end_date DATE,
  contract_value NUMERIC(16,2),
  status public.project_status NOT NULL DEFAULT 'planning',
  project_manager_id UUID REFERENCES auth.users(id),
  location TEXT,
  progress_pct INT DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.sites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  address TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  geofence_radius_m INT DEFAULT 200,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.inventory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_code TEXT UNIQUE,
  name TEXT NOT NULL,
  category TEXT,
  uom TEXT,
  make TEXT,
  current_stock NUMERIC(14,3) DEFAULT 0,
  min_stock NUMERIC(14,3) DEFAULT 0,
  warehouse TEXT,
  rate NUMERIC(14,2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_no TEXT UNIQUE,
  client_id UUID REFERENCES public.clients(id),
  project_id UUID REFERENCES public.projects(id),
  invoice_date DATE DEFAULT CURRENT_DATE,
  due_date DATE,
  amount NUMERIC(16,2) DEFAULT 0,
  gst_amount NUMERIC(14,2) DEFAULT 0,
  total NUMERIC(16,2) DEFAULT 0,
  paid_amount NUMERIC(16,2) DEFAULT 0,
  retention NUMERIC(14,2) DEFAULT 0,
  status public.invoice_status NOT NULL DEFAULT 'draft',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  category TEXT,
  module TEXT,
  reference_id TEXT,
  file_url TEXT,
  version INT DEFAULT 1,
  uploaded_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =========================================================
-- RLS
-- =========================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payslips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appraisals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.boqs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.boq_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;

-- Profiles
CREATE POLICY "profiles_self_read" ON public.profiles FOR SELECT TO authenticated USING (auth.uid() = id OR public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'hr'));
CREATE POLICY "profiles_self_update" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id OR public.is_admin(auth.uid()));
CREATE POLICY "profiles_admin_insert" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id OR public.is_admin(auth.uid()));

-- user_roles
CREATE POLICY "roles_self_read" ON public.user_roles FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'hr'));
CREATE POLICY "roles_admin_write" ON public.user_roles FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- Audit log: admin read only, system insert
CREATE POLICY "audit_admin_read" ON public.audit_log FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));
CREATE POLICY "audit_authenticated_insert" ON public.audit_log FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

-- Generic helper: any authenticated employee can read; HR/admins can write
-- (We inline policies per table for clarity)

-- Employees
CREATE POLICY "emp_read_all" ON public.employees FOR SELECT TO authenticated USING (true);
CREATE POLICY "emp_hr_write" ON public.employees FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'hr'))
  WITH CHECK (public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'hr'));

-- Attendance: employees see own; HR/managers/admins see all; employees insert own
CREATE POLICY "att_self_or_admin_read" ON public.attendance FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.employees e WHERE e.id = attendance.employee_id AND e.user_id = auth.uid())
    OR public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'hr') OR public.has_role(auth.uid(),'project_manager')
  );
CREATE POLICY "att_self_insert" ON public.attendance FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.employees e WHERE e.id = attendance.employee_id AND e.user_id = auth.uid())
    OR public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'hr')
  );
CREATE POLICY "att_self_update" ON public.attendance FOR UPDATE TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.employees e WHERE e.id = attendance.employee_id AND e.user_id = auth.uid())
    OR public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'hr')
  );
CREATE POLICY "att_admin_delete" ON public.attendance FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'hr'));

-- Employee locations: employee inserts own, managers/HR/admins read
CREATE POLICY "loc_self_insert" ON public.employee_locations FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.employees e WHERE e.id = employee_locations.employee_id AND e.user_id = auth.uid()));
CREATE POLICY "loc_admin_read" ON public.employee_locations FOR SELECT TO authenticated
  USING (
    public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'hr') OR public.has_role(auth.uid(),'project_manager')
    OR EXISTS (SELECT 1 FROM public.employees e WHERE e.id = employee_locations.employee_id AND e.user_id = auth.uid())
  );

-- Leave
CREATE POLICY "leave_read" ON public.leave_requests FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.employees e WHERE e.id = leave_requests.employee_id AND e.user_id = auth.uid())
    OR public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'hr') OR public.has_role(auth.uid(),'project_manager')
  );
CREATE POLICY "leave_self_insert" ON public.leave_requests FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.employees e WHERE e.id = leave_requests.employee_id AND e.user_id = auth.uid()));
CREATE POLICY "leave_admin_update" ON public.leave_requests FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'hr') OR public.has_role(auth.uid(),'project_manager'));

-- Payroll: HR/accounts/admin only
CREATE POLICY "payroll_priv_read" ON public.payroll_runs FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'hr') OR public.has_role(auth.uid(),'accounts'));
CREATE POLICY "payroll_priv_write" ON public.payroll_runs FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'hr') OR public.has_role(auth.uid(),'accounts'))
  WITH CHECK (public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'hr') OR public.has_role(auth.uid(),'accounts'));

-- Payslips: employee sees own, HR/accounts/admins see all
CREATE POLICY "payslip_self_or_priv_read" ON public.payslips FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.employees e WHERE e.id = payslips.employee_id AND e.user_id = auth.uid())
    OR public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'hr') OR public.has_role(auth.uid(),'accounts')
  );
CREATE POLICY "payslip_priv_write" ON public.payslips FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'hr') OR public.has_role(auth.uid(),'accounts'))
  WITH CHECK (public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'hr') OR public.has_role(auth.uid(),'accounts'));

-- Appraisals
CREATE POLICY "appr_self_or_priv_read" ON public.appraisals FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.employees e WHERE e.id = appraisals.employee_id AND e.user_id = auth.uid())
    OR public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'hr')
  );
CREATE POLICY "appr_priv_write" ON public.appraisals FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'hr'))
  WITH CHECK (public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'hr'));

-- Generic policies for module skeletons: read by all employees, write by admins + relevant role
DO $$
DECLARE t TEXT;
BEGIN
  FOR t IN SELECT unnest(ARRAY['clients','tenders','boqs','boq_items','vendors','purchase_orders','projects','sites','inventory_items','invoices','documents'])
  LOOP
    EXECUTE format('CREATE POLICY "%1$s_read_all" ON public.%1$s FOR SELECT TO authenticated USING (true)', t);
    EXECUTE format('CREATE POLICY "%1$s_priv_write" ON public.%1$s FOR ALL TO authenticated USING (public.is_admin(auth.uid()) OR public.has_role(auth.uid(),''hr'') OR public.has_role(auth.uid(),''tender_manager'') OR public.has_role(auth.uid(),''project_manager'') OR public.has_role(auth.uid(),''purchase_manager'') OR public.has_role(auth.uid(),''accounts'') OR public.has_role(auth.uid(),''store_keeper'')) WITH CHECK (public.is_admin(auth.uid()) OR public.has_role(auth.uid(),''hr'') OR public.has_role(auth.uid(),''tender_manager'') OR public.has_role(auth.uid(),''project_manager'') OR public.has_role(auth.uid(),''purchase_manager'') OR public.has_role(auth.uid(),''accounts'') OR public.has_role(auth.uid(),''store_keeper''))', t);
  END LOOP;
END $$;

-- updated_at trigger
CREATE OR REPLACE FUNCTION public.set_updated_at() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;
CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_employees_updated BEFORE UPDATE ON public.employees FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Realtime for live map
ALTER PUBLICATION supabase_realtime ADD TABLE public.employee_locations;
