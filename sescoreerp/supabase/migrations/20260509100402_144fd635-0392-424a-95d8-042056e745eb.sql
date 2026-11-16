
ALTER TABLE public.qa_ncrs
  ADD COLUMN IF NOT EXISTS photos text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS verified_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS verified_at timestamptz;

-- Auto numbering
CREATE OR REPLACE FUNCTION public.qa_ncr_set_no()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n bigint;
BEGIN
  IF NEW.ncr_no IS NULL OR NEW.ncr_no = '' THEN
    SELECT COUNT(*)+1 INTO n FROM public.qa_ncrs
      WHERE date_trunc('year', created_at) = date_trunc('year', now());
    NEW.ncr_no := 'NCR-' || to_char(now(),'YYYY') || '-' || lpad(n::text, 5, '0');
  END IF;
  RETURN NEW;
END;$$;

DROP TRIGGER IF EXISTS trg_qa_ncr_set_no ON public.qa_ncrs;
CREATE TRIGGER trg_qa_ncr_set_no
  BEFORE INSERT ON public.qa_ncrs
  FOR EACH ROW EXECUTE FUNCTION public.qa_ncr_set_no();

-- Audit table
CREATE TABLE IF NOT EXISTS public.qa_ncr_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ncr_id uuid NOT NULL REFERENCES public.qa_ncrs(id) ON DELETE CASCADE,
  action text NOT NULL,
  from_status text,
  to_status text,
  actor_id uuid,
  actor_name text,
  actor_role text,
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_qa_ncr_audit_ncr ON public.qa_ncr_audit(ncr_id, created_at DESC);

ALTER TABLE public.qa_ncr_audit ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "view qa_ncr_audit" ON public.qa_ncr_audit;
CREATE POLICY "view qa_ncr_audit" ON public.qa_ncr_audit FOR SELECT TO authenticated USING (true);

-- Audit trigger
CREATE OR REPLACE FUNCTION public.qa_ncr_audit_log()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _name text; _role text; _action text;
BEGIN
  SELECT full_name INTO _name FROM public.profiles WHERE id = auth.uid();
  SELECT role::text INTO _role FROM public.user_roles WHERE user_id = auth.uid() LIMIT 1;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.qa_ncr_audit(ncr_id, action, to_status, actor_id, actor_name, actor_role, details)
    VALUES (NEW.id, 'raised', NEW.status::text, auth.uid(), _name, _role,
      jsonb_build_object('severity', NEW.severity, 'project_id', NEW.project_id));
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    _action := CASE NEW.status::text
                 WHEN 'accepted' THEN 'accepted'
                 WHEN 'rework' THEN 'rework_required'
                 WHEN 'closed' THEN 'closed'
                 WHEN 'rejected' THEN 'rejected'
                 ELSE 'status_changed' END;
    INSERT INTO public.qa_ncr_audit(ncr_id, action, from_status, to_status, actor_id, actor_name, actor_role, details)
    VALUES (NEW.id, _action, OLD.status::text, NEW.status::text, auth.uid(), _name, _role,
      jsonb_build_object('root_cause', NEW.root_cause, 'corrective_action', NEW.corrective_action));

    IF NEW.status = 'closed' AND OLD.status <> 'closed' THEN
      NEW.closed_at := COALESCE(NEW.closed_at, now());
      NEW.verified_by := COALESCE(NEW.verified_by, auth.uid());
      NEW.verified_at := COALESCE(NEW.verified_at, now());
    END IF;
  END IF;

  IF NEW.assigned_to IS DISTINCT FROM OLD.assigned_to THEN
    INSERT INTO public.qa_ncr_audit(ncr_id, action, actor_id, actor_name, actor_role, details)
    VALUES (NEW.id, 'reassigned', auth.uid(), _name, _role,
      jsonb_build_object('from', OLD.assigned_to, 'to', NEW.assigned_to));
  END IF;

  RETURN NEW;
END;$$;

DROP TRIGGER IF EXISTS trg_qa_ncr_audit ON public.qa_ncrs;
CREATE TRIGGER trg_qa_ncr_audit
  BEFORE INSERT OR UPDATE ON public.qa_ncrs
  FOR EACH ROW EXECUTE FUNCTION public.qa_ncr_audit_log();
