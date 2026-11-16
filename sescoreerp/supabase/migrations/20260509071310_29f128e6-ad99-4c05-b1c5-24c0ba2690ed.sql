
-- Enums
DO $$ BEGIN
  CREATE TYPE public.equipment_category AS ENUM ('excavator','crane','dg','vehicle','tool','other');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE public.equipment_status AS ENUM ('idle','deployed','maintenance','breakdown','retired');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE public.equipment_ownership AS ENUM ('owned','rented','leased');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Equipment registry
CREATE TABLE public.equipment (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  category public.equipment_category NOT NULL DEFAULT 'other',
  make text, model text, reg_no text,
  ownership public.equipment_ownership NOT NULL DEFAULT 'owned',
  purchase_date date, purchase_cost numeric(14,2),
  vendor_id uuid REFERENCES public.vendors(id) ON DELETE SET NULL,
  current_status public.equipment_status NOT NULL DEFAULT 'idle',
  home_warehouse_id uuid REFERENCES public.warehouses(id) ON DELETE SET NULL,
  hour_meter_reading numeric(10,1) NOT NULL DEFAULT 0,
  photo_url text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_equipment_updated BEFORE UPDATE ON public.equipment FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
ALTER TABLE public.equipment ENABLE ROW LEVEL SECURITY;
CREATE POLICY "eq_read" ON public.equipment FOR SELECT TO authenticated USING (true);
CREATE POLICY "eq_write" ON public.equipment FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','store_keeper']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','store_keeper']::app_role[]));

-- Assignments
CREATE TABLE public.equipment_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  equipment_id uuid NOT NULL REFERENCES public.equipment(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  assigned_from date NOT NULL DEFAULT CURRENT_DATE,
  assigned_to date,
  operator_employee_id uuid REFERENCES public.employees(id) ON DELETE SET NULL,
  hourly_rate numeric(10,2),
  opening_hours numeric(10,1),
  closing_hours numeric(10,1),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_eq_assign_active ON public.equipment_assignments(equipment_id) WHERE assigned_to IS NULL;
CREATE INDEX idx_eq_assign_project ON public.equipment_assignments(project_id);
ALTER TABLE public.equipment_assignments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ea_read" ON public.equipment_assignments FOR SELECT TO authenticated USING (true);
CREATE POLICY "ea_write" ON public.equipment_assignments FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','store_keeper']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','store_keeper']::app_role[]));

-- Fuel logs
CREATE TABLE public.equipment_fuel_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  equipment_id uuid NOT NULL REFERENCES public.equipment(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  log_date date NOT NULL DEFAULT CURRENT_DATE,
  fuel_type text NOT NULL DEFAULT 'diesel',
  litres numeric(10,2) NOT NULL,
  rate numeric(10,2),
  amount numeric(12,2),
  hour_meter numeric(10,1),
  odometer numeric(10,1),
  vendor_id uuid REFERENCES public.vendors(id) ON DELETE SET NULL,
  filled_by uuid,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_fuel_eq_date ON public.equipment_fuel_logs(equipment_id, log_date DESC);
ALTER TABLE public.equipment_fuel_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fl_read" ON public.equipment_fuel_logs FOR SELECT TO authenticated USING (true);
CREATE POLICY "fl_insert" ON public.equipment_fuel_logs FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','store_keeper','site_engineer','accounts']::app_role[]));
CREATE POLICY "fl_update_admin" ON public.equipment_fuel_logs FOR UPDATE TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts']::app_role[]));
CREATE POLICY "fl_delete_admin" ON public.equipment_fuel_logs FOR DELETE TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin']::app_role[]));

-- Maintenance
CREATE TABLE public.equipment_maintenance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  equipment_id uuid NOT NULL REFERENCES public.equipment(id) ON DELETE CASCADE,
  type text NOT NULL DEFAULT 'preventive',
  scheduled_date date,
  performed_date date,
  hours_at_service numeric(10,1),
  cost numeric(12,2),
  vendor_id uuid REFERENCES public.vendors(id) ON DELETE SET NULL,
  parts_used jsonb DEFAULT '[]'::jsonb,
  description text,
  next_due_hours numeric(10,1),
  next_due_date date,
  status text NOT NULL DEFAULT 'planned',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_eq_maint_updated BEFORE UPDATE ON public.equipment_maintenance FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE INDEX idx_maint_eq ON public.equipment_maintenance(equipment_id, scheduled_date DESC);
ALTER TABLE public.equipment_maintenance ENABLE ROW LEVEL SECURITY;
CREATE POLICY "em_read" ON public.equipment_maintenance FOR SELECT TO authenticated USING (true);
CREATE POLICY "em_write" ON public.equipment_maintenance FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','store_keeper']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','store_keeper']::app_role[]));

-- Breakdowns
CREATE TABLE public.equipment_breakdowns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  equipment_id uuid NOT NULL REFERENCES public.equipment(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  reported_at timestamptz NOT NULL DEFAULT now(),
  reported_by uuid,
  description text NOT NULL,
  severity text NOT NULL DEFAULT 'medium',
  downtime_hours numeric(8,1),
  resolved_at timestamptz,
  root_cause text,
  resolution text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_eq_brk_updated BEFORE UPDATE ON public.equipment_breakdowns FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE INDEX idx_brk_active ON public.equipment_breakdowns(equipment_id) WHERE resolved_at IS NULL;
ALTER TABLE public.equipment_breakdowns ENABLE ROW LEVEL SECURITY;
CREATE POLICY "eb_read" ON public.equipment_breakdowns FOR SELECT TO authenticated USING (true);
CREATE POLICY "eb_insert" ON public.equipment_breakdowns FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','store_keeper','site_engineer']::app_role[]));
CREATE POLICY "eb_update" ON public.equipment_breakdowns FOR UPDATE TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','store_keeper']::app_role[]));
CREATE POLICY "eb_delete" ON public.equipment_breakdowns FOR DELETE TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin']::app_role[]));

-- ===== Triggers =====

-- Assignment open/close updates equipment.current_status
CREATE OR REPLACE FUNCTION public.eq_assign_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (TG_OP = 'INSERT' AND NEW.assigned_to IS NULL) THEN
    UPDATE public.equipment SET current_status = 'deployed' WHERE id = NEW.equipment_id AND current_status NOT IN ('breakdown','maintenance','retired');
  ELSIF (TG_OP = 'UPDATE' AND OLD.assigned_to IS NULL AND NEW.assigned_to IS NOT NULL) THEN
    -- closed assignment; if no other active assignments, set to idle
    IF NOT EXISTS (SELECT 1 FROM public.equipment_assignments WHERE equipment_id = NEW.equipment_id AND assigned_to IS NULL AND id <> NEW.id) THEN
      UPDATE public.equipment SET current_status = 'idle' WHERE id = NEW.equipment_id AND current_status = 'deployed';
    END IF;
  END IF;
  RETURN NEW;
END;$$;
REVOKE EXECUTE ON FUNCTION public.eq_assign_status() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_eq_assign_status AFTER INSERT OR UPDATE OF assigned_to ON public.equipment_assignments
  FOR EACH ROW EXECUTE FUNCTION public.eq_assign_status();

-- Breakdown insert/resolve updates status + notifies
CREATE OR REPLACE FUNCTION public.eq_breakdown_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE eq_name text;
BEGIN
  SELECT name INTO eq_name FROM public.equipment WHERE id = NEW.equipment_id;
  IF (TG_OP = 'INSERT') THEN
    UPDATE public.equipment SET current_status = 'breakdown' WHERE id = NEW.equipment_id;
    PERFORM public.notify_role('project_manager'::app_role, 'equipment.breakdown',
      'Equipment breakdown: ' || COALESCE(eq_name,''),
      LEFT(NEW.description, 200), '/equipment/breakdowns', 'equipment_breakdowns', NEW.id::text);
    PERFORM public.notify_role('accounts'::app_role, 'equipment.breakdown',
      'Equipment breakdown: ' || COALESCE(eq_name,''),
      LEFT(NEW.description, 200), '/equipment/breakdowns', 'equipment_breakdowns', NEW.id::text);
  ELSIF (TG_OP = 'UPDATE' AND OLD.resolved_at IS NULL AND NEW.resolved_at IS NOT NULL) THEN
    -- restore to deployed if active assignment exists, else idle
    IF EXISTS (SELECT 1 FROM public.equipment_assignments WHERE equipment_id = NEW.equipment_id AND assigned_to IS NULL) THEN
      UPDATE public.equipment SET current_status = 'deployed' WHERE id = NEW.equipment_id;
    ELSE
      UPDATE public.equipment SET current_status = 'idle' WHERE id = NEW.equipment_id;
    END IF;
  END IF;
  RETURN NEW;
END;$$;
REVOKE EXECUTE ON FUNCTION public.eq_breakdown_status() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_eq_breakdown AFTER INSERT OR UPDATE OF resolved_at ON public.equipment_breakdowns
  FOR EACH ROW EXECUTE FUNCTION public.eq_breakdown_status();

-- Maintenance status flow
CREATE OR REPLACE FUNCTION public.eq_maint_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status) THEN
    IF NEW.status = 'in_progress' THEN
      UPDATE public.equipment SET current_status = 'maintenance' WHERE id = NEW.equipment_id;
    ELSIF NEW.status = 'done' THEN
      IF EXISTS (SELECT 1 FROM public.equipment_assignments WHERE equipment_id = NEW.equipment_id AND assigned_to IS NULL) THEN
        UPDATE public.equipment SET current_status = 'deployed' WHERE id = NEW.equipment_id AND current_status = 'maintenance';
      ELSE
        UPDATE public.equipment SET current_status = 'idle' WHERE id = NEW.equipment_id AND current_status = 'maintenance';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;$$;
REVOKE EXECUTE ON FUNCTION public.eq_maint_status() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_eq_maint_status AFTER UPDATE OF status ON public.equipment_maintenance
  FOR EACH ROW EXECUTE FUNCTION public.eq_maint_status();

-- Fuel log: bump hour meter
CREATE OR REPLACE FUNCTION public.eq_fuel_meter()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.hour_meter IS NOT NULL THEN
    UPDATE public.equipment SET hour_meter_reading = NEW.hour_meter
      WHERE id = NEW.equipment_id AND NEW.hour_meter > hour_meter_reading;
  END IF;
  IF NEW.amount IS NULL AND NEW.litres IS NOT NULL AND NEW.rate IS NOT NULL THEN
    NEW.amount := NEW.litres * NEW.rate;
  END IF;
  RETURN NEW;
END;$$;
REVOKE EXECUTE ON FUNCTION public.eq_fuel_meter() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_eq_fuel_meter BEFORE INSERT ON public.equipment_fuel_logs
  FOR EACH ROW EXECUTE FUNCTION public.eq_fuel_meter();
