
-- Equipment transfer workflow with approval and audit trail
CREATE TYPE public.equipment_transfer_status AS ENUM ('pending','approved','rejected','in_transit','completed','cancelled');

CREATE TABLE public.equipment_transfers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_no text NOT NULL UNIQUE,
  equipment_id uuid NOT NULL REFERENCES public.equipment(id) ON DELETE CASCADE,
  from_project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  from_warehouse_id uuid REFERENCES public.warehouses(id) ON DELETE SET NULL,
  to_project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  to_warehouse_id uuid REFERENCES public.warehouses(id) ON DELETE SET NULL,
  reason text,
  expected_date date,
  status public.equipment_transfer_status NOT NULL DEFAULT 'pending',
  requested_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  rejection_reason text,
  dispatched_at timestamptz,
  received_at timestamptz,
  received_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  hour_meter_at_transfer numeric(10,1),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (to_project_id IS NOT NULL OR to_warehouse_id IS NOT NULL)
);

CREATE INDEX idx_eqt_equipment ON public.equipment_transfers(equipment_id);
CREATE INDEX idx_eqt_status ON public.equipment_transfers(status);

ALTER TABLE public.equipment_transfers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "eqt_read" ON public.equipment_transfers FOR SELECT TO authenticated USING (true);
CREATE POLICY "eqt_insert" ON public.equipment_transfers FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','store_keeper']::public.app_role[]));
CREATE POLICY "eqt_update" ON public.equipment_transfers FOR UPDATE TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','store_keeper']::public.app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','project_manager','store_keeper']::public.app_role[]));
CREATE POLICY "eqt_delete" ON public.equipment_transfers FOR DELETE TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin']::public.app_role[]));

CREATE TRIGGER trg_eqt_updated BEFORE UPDATE ON public.equipment_transfers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Audit log for transfers
CREATE TABLE public.equipment_transfer_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_id uuid NOT NULL REFERENCES public.equipment_transfers(id) ON DELETE CASCADE,
  action text NOT NULL,
  from_status public.equipment_transfer_status,
  to_status public.equipment_transfer_status,
  actor_id uuid,
  actor_name text,
  actor_role text,
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_eqta_transfer ON public.equipment_transfer_audit(transfer_id);

ALTER TABLE public.equipment_transfer_audit ENABLE ROW LEVEL SECURITY;
CREATE POLICY "eqta_read" ON public.equipment_transfer_audit FOR SELECT TO authenticated USING (true);
CREATE POLICY "eqta_insert" ON public.equipment_transfer_audit FOR INSERT TO authenticated WITH CHECK (true);

-- Auto-generate transfer_no
CREATE OR REPLACE FUNCTION public.eqt_set_transfer_no()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n bigint;
BEGIN
  IF NEW.transfer_no IS NULL OR NEW.transfer_no = '' THEN
    SELECT COUNT(*)+1 INTO n FROM public.equipment_transfers
      WHERE date_trunc('year', created_at) = date_trunc('year', now());
    NEW.transfer_no := 'EQT-' || to_char(now(),'YYYY') || '-' || lpad(n::text, 5, '0');
  END IF;
  RETURN NEW;
END;$$;

CREATE TRIGGER trg_eqt_no BEFORE INSERT ON public.equipment_transfers
  FOR EACH ROW EXECUTE FUNCTION public.eqt_set_transfer_no();

-- Audit + workflow trigger
CREATE OR REPLACE FUNCTION public.eqt_workflow()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _name text; _role text; _action text;
BEGIN
  SELECT full_name INTO _name FROM public.profiles WHERE id = auth.uid();
  SELECT role::text INTO _role FROM public.user_roles WHERE user_id = auth.uid() LIMIT 1;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.equipment_transfer_audit(transfer_id, action, to_status, actor_id, actor_name, actor_role, details)
    VALUES (NEW.id, 'created', NEW.status, auth.uid(), _name, _role,
      jsonb_build_object('to_project_id', NEW.to_project_id, 'to_warehouse_id', NEW.to_warehouse_id, 'reason', NEW.reason));
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    _action := CASE NEW.status::text
                 WHEN 'approved' THEN 'approved'
                 WHEN 'rejected' THEN 'rejected'
                 WHEN 'in_transit' THEN 'dispatched'
                 WHEN 'completed' THEN 'received'
                 WHEN 'cancelled' THEN 'cancelled'
                 ELSE 'status_changed' END;

    INSERT INTO public.equipment_transfer_audit(transfer_id, action, from_status, to_status, actor_id, actor_name, actor_role, details)
    VALUES (NEW.id, _action, OLD.status, NEW.status, auth.uid(), _name, _role,
      jsonb_build_object('rejection_reason', NEW.rejection_reason, 'notes', NEW.notes));

    -- On approval, stamp approver
    IF NEW.status = 'approved' AND OLD.status = 'pending' THEN
      NEW.approved_by := auth.uid();
      NEW.approved_at := now();
    END IF;

    -- On dispatch
    IF NEW.status = 'in_transit' AND OLD.status = 'approved' THEN
      NEW.dispatched_at := COALESCE(NEW.dispatched_at, now());
    END IF;

    -- On completion: close active assignment, optionally open new one, update home warehouse
    IF NEW.status = 'completed' THEN
      NEW.received_at := COALESCE(NEW.received_at, now());
      NEW.received_by := COALESCE(NEW.received_by, auth.uid());

      -- Close active assignments
      UPDATE public.equipment_assignments
        SET assigned_to = CURRENT_DATE,
            closing_hours = COALESCE(NEW.hour_meter_at_transfer, closing_hours)
        WHERE equipment_id = NEW.equipment_id AND assigned_to IS NULL;

      -- Open new assignment if going to a project
      IF NEW.to_project_id IS NOT NULL THEN
        INSERT INTO public.equipment_assignments(equipment_id, project_id, assigned_from, opening_hours, notes)
        VALUES (NEW.equipment_id, NEW.to_project_id, CURRENT_DATE, NEW.hour_meter_at_transfer,
                'Auto-created via transfer ' || NEW.transfer_no);
      END IF;

      -- Update home warehouse if specified
      IF NEW.to_warehouse_id IS NOT NULL THEN
        UPDATE public.equipment SET home_warehouse_id = NEW.to_warehouse_id WHERE id = NEW.equipment_id;
      END IF;

      -- Update hour meter
      IF NEW.hour_meter_at_transfer IS NOT NULL THEN
        UPDATE public.equipment SET hour_meter_reading = NEW.hour_meter_at_transfer
          WHERE id = NEW.equipment_id AND NEW.hour_meter_at_transfer > hour_meter_reading;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;$$;

CREATE TRIGGER trg_eqt_audit_insert AFTER INSERT ON public.equipment_transfers
  FOR EACH ROW EXECUTE FUNCTION public.eqt_workflow();

CREATE TRIGGER trg_eqt_workflow BEFORE UPDATE ON public.equipment_transfers
  FOR EACH ROW EXECUTE FUNCTION public.eqt_workflow();

-- Notify on new transfer request
CREATE OR REPLACE FUNCTION public.notify_eqt_new()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.notify_role('project_manager'::app_role, 'equipment.transfer',
    'Equipment transfer request ' || NEW.transfer_no,
    'Awaiting approval',
    '/equipment/transfers',
    'equipment_transfers', NEW.id::text);
  RETURN NEW;
END;$$;

CREATE TRIGGER trg_eqt_notify_new AFTER INSERT ON public.equipment_transfers
  FOR EACH ROW EXECUTE FUNCTION public.notify_eqt_new();
