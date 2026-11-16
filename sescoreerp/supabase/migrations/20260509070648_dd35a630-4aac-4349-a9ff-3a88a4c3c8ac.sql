
-- Notification preferences (per-user, per-type opt-out)
CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id uuid NOT NULL,
  type text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, type)
);
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "np_self_all" ON public.notification_preferences
  FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Core dispatcher: notify a list of users (skips muted)
CREATE OR REPLACE FUNCTION public.notify_users(
  _user_ids uuid[], _type text, _title text, _body text DEFAULT NULL,
  _link text DEFAULT NULL, _related_table text DEFAULT NULL, _related_id text DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notifications (user_id, type, title, body, link, related_table, related_id)
  SELECT u, _type, _title, _body, _link, _related_table, _related_id
  FROM unnest(_user_ids) AS u
  WHERE u IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.notification_preferences p
      WHERE p.user_id = u AND p.type = _type AND p.enabled = false
    );
END;$$;

-- Notify everyone with a given role
CREATE OR REPLACE FUNCTION public.notify_role(
  _role app_role, _type text, _title text, _body text DEFAULT NULL,
  _link text DEFAULT NULL, _related_table text DEFAULT NULL, _related_id text DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE ids uuid[];
BEGIN
  SELECT array_agg(DISTINCT user_id) INTO ids FROM public.user_roles WHERE role = _role;
  IF ids IS NOT NULL THEN
    PERFORM public.notify_users(ids, _type, _title, _body, _link, _related_table, _related_id);
  END IF;
END;$$;

-- ===== Triggers =====

-- Leave requests: new request -> notify HR/admin/PM
CREATE OR REPLACE FUNCTION public.notify_leave_request_new()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE emp_name text; ids uuid[];
BEGIN
  SELECT full_name INTO emp_name FROM public.profiles
    WHERE id = (SELECT user_id FROM public.employees WHERE id = NEW.employee_id LIMIT 1);
  SELECT array_agg(DISTINCT user_id) INTO ids FROM public.user_roles
    WHERE role IN ('super_admin','admin','hr','project_manager');
  IF ids IS NOT NULL THEN
    PERFORM public.notify_users(
      ids, 'leave.request',
      'New leave request',
      COALESCE(emp_name,'Employee') || ' requested ' || NEW.leave_type::text || ' from ' || NEW.start_date,
      '/hrms/leave', 'leave_requests', NEW.id::text
    );
  END IF;
  RETURN NEW;
END;$$;
DROP TRIGGER IF EXISTS trg_notify_leave_new ON public.leave_requests;
CREATE TRIGGER trg_notify_leave_new AFTER INSERT ON public.leave_requests
  FOR EACH ROW EXECUTE FUNCTION public.notify_leave_request_new();

-- Leave requests: status change -> notify employee
CREATE OR REPLACE FUNCTION public.notify_leave_request_decision()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE emp_uid uuid;
BEGIN
  IF NEW.status = OLD.status THEN RETURN NEW; END IF;
  SELECT user_id INTO emp_uid FROM public.employees WHERE id = NEW.employee_id;
  IF emp_uid IS NOT NULL AND NEW.status IN ('approved','rejected') THEN
    PERFORM public.notify_users(
      ARRAY[emp_uid], 'leave.decision',
      'Leave ' || NEW.status::text,
      'Your ' || NEW.leave_type::text || ' request from ' || NEW.start_date || ' was ' || NEW.status::text,
      '/hrms/leave', 'leave_requests', NEW.id::text
    );
  END IF;
  RETURN NEW;
END;$$;
DROP TRIGGER IF EXISTS trg_notify_leave_decision ON public.leave_requests;
CREATE TRIGGER trg_notify_leave_decision AFTER UPDATE OF status ON public.leave_requests
  FOR EACH ROW EXECUTE FUNCTION public.notify_leave_request_decision();

-- Purchase indent: new -> notify purchase_manager
CREATE OR REPLACE FUNCTION public.notify_indent_new()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.notify_role(
    'purchase_manager'::app_role, 'indent.new',
    'New purchase indent ' || NEW.indent_no,
    'Awaiting your review',
    '/procurement/indents/' || NEW.id::text,
    'purchase_indents', NEW.id::text
  );
  RETURN NEW;
END;$$;
DROP TRIGGER IF EXISTS trg_notify_indent_new ON public.purchase_indents;
CREATE TRIGGER trg_notify_indent_new AFTER INSERT ON public.purchase_indents
  FOR EACH ROW EXECUTE FUNCTION public.notify_indent_new();

-- Vendor invoice variance -> notify accounts
CREATE OR REPLACE FUNCTION public.notify_vinv_variance()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.match_status = 'variance' AND (TG_OP = 'INSERT' OR OLD.match_status IS DISTINCT FROM NEW.match_status) THEN
    PERFORM public.notify_role(
      'accounts'::app_role, 'invoice.variance',
      '3-way match variance: ' || NEW.invoice_no,
      'Variance amount ' || COALESCE(NEW.variance_amount::text,'0'),
      '/procurement/variance-approvals',
      'vendor_invoices', NEW.id::text
    );
  END IF;
  RETURN NEW;
END;$$;
DROP TRIGGER IF EXISTS trg_notify_vinv_variance ON public.vendor_invoices;
CREATE TRIGGER trg_notify_vinv_variance AFTER INSERT OR UPDATE OF match_status ON public.vendor_invoices
  FOR EACH ROW EXECUTE FUNCTION public.notify_vinv_variance();

-- RA bill new -> notify accounts
CREATE OR REPLACE FUNCTION public.notify_rabill_new()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.notify_role(
    'accounts'::app_role, 'rabill.new',
    'New RA bill submitted',
    'Project RA bill awaiting invoicing',
    '/projects/' || COALESCE(NEW.project_id::text,'') || '/ra-bills',
    'ra_bills', NEW.id::text
  );
  RETURN NEW;
END;$$;
DROP TRIGGER IF EXISTS trg_notify_rabill_new ON public.ra_bills;
CREATE TRIGGER trg_notify_rabill_new AFTER INSERT ON public.ra_bills
  FOR EACH ROW EXECUTE FUNCTION public.notify_rabill_new();
