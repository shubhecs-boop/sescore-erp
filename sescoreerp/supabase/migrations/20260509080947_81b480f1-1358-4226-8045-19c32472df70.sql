
-- 1. Generalise procurement_approvals to also cover quote/contract
ALTER TABLE public.procurement_approvals DROP CONSTRAINT IF EXISTS procurement_approvals_entity_type_check;
ALTER TABLE public.procurement_approvals ADD CONSTRAINT procurement_approvals_entity_type_check
  CHECK (entity_type = ANY (ARRAY['po','grn','quote','contract']));

DROP POLICY IF EXISTS pa_priv_insert ON public.procurement_approvals;
CREATE POLICY pa_priv_insert ON public.procurement_approvals FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role(auth.uid(),
    ARRAY['super_admin','admin','accounts','purchase_manager','store_keeper','tender_manager']::public.app_role[]));

-- 2. approval_status columns
ALTER TABLE public.quotations ADD COLUMN IF NOT EXISTS approval_status text NOT NULL DEFAULT 'draft'
  CHECK (approval_status IN ('draft','pending_review','approved','rejected'));
ALTER TABLE public.contracts  ADD COLUMN IF NOT EXISTS approval_status text NOT NULL DEFAULT 'draft'
  CHECK (approval_status IN ('draft','pending_review','approved','rejected'));

-- 3. Change-log table
CREATE TABLE IF NOT EXISTS public.record_change_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type text NOT NULL CHECK (entity_type IN ('quote','contract')),
  entity_id uuid NOT NULL,
  field text NOT NULL,
  old_value jsonb,
  new_value jsonb,
  actor_id uuid,
  actor_name text,
  actor_role text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_rcl_entity ON public.record_change_log(entity_type, entity_id, created_at DESC);
ALTER TABLE public.record_change_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rcl_read ON public.record_change_log;
CREATE POLICY rcl_read ON public.record_change_log FOR SELECT TO authenticated USING (true);
-- no insert policy: rows only inserted by SECURITY DEFINER triggers

-- 4. Diff helper
CREATE OR REPLACE FUNCTION public._log_change(
  _entity text, _id uuid, _field text, _old jsonb, _new jsonb
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _name text; _role text;
BEGIN
  SELECT full_name INTO _name FROM public.profiles WHERE id = auth.uid();
  SELECT role::text INTO _role FROM public.user_roles WHERE user_id = auth.uid() LIMIT 1;
  INSERT INTO public.record_change_log(entity_type, entity_id, field, old_value, new_value, actor_id, actor_name, actor_role)
  VALUES (_entity, _id, _field, _old, _new, auth.uid(), _name, _role);
END;$$;

-- 5. Quotations diff trigger
CREATE OR REPLACE FUNCTION public.quotations_audit_diff()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE material_changed boolean := false;
BEGIN
  IF NEW.title IS DISTINCT FROM OLD.title THEN PERFORM public._log_change('quote', NEW.id, 'title', to_jsonb(OLD.title), to_jsonb(NEW.title)); END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN PERFORM public._log_change('quote', NEW.id, 'status', to_jsonb(OLD.status), to_jsonb(NEW.status)); END IF;
  IF NEW.total IS DISTINCT FROM OLD.total THEN PERFORM public._log_change('quote', NEW.id, 'total', to_jsonb(OLD.total), to_jsonb(NEW.total)); material_changed := true; END IF;
  IF NEW.valid_until IS DISTINCT FROM OLD.valid_until THEN PERFORM public._log_change('quote', NEW.id, 'valid_until', to_jsonb(OLD.valid_until), to_jsonb(NEW.valid_until)); END IF;
  IF NEW.terms IS DISTINCT FROM OLD.terms THEN PERFORM public._log_change('quote', NEW.id, 'terms', to_jsonb(OLD.terms), to_jsonb(NEW.terms)); material_changed := true; END IF;
  IF NEW.notes IS DISTINCT FROM OLD.notes THEN PERFORM public._log_change('quote', NEW.id, 'notes', to_jsonb(OLD.notes), to_jsonb(NEW.notes)); END IF;
  IF material_changed AND OLD.approval_status = 'approved' AND NEW.approval_status = OLD.approval_status THEN
    NEW.approval_status := 'draft';
    PERFORM public._log_change('quote', NEW.id, 'approval_status', to_jsonb('approved'::text), to_jsonb('draft (invalidated by edit)'::text));
  END IF;
  RETURN NEW;
END;$$;

DROP TRIGGER IF EXISTS trg_quotations_audit ON public.quotations;
CREATE TRIGGER trg_quotations_audit BEFORE UPDATE ON public.quotations
  FOR EACH ROW EXECUTE FUNCTION public.quotations_audit_diff();

-- 6. Contracts diff trigger
CREATE OR REPLACE FUNCTION public.contracts_audit_diff()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE material_changed boolean := false;
BEGIN
  IF NEW.title IS DISTINCT FROM OLD.title THEN PERFORM public._log_change('contract', NEW.id, 'title', to_jsonb(OLD.title), to_jsonb(NEW.title)); END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN PERFORM public._log_change('contract', NEW.id, 'status', to_jsonb(OLD.status), to_jsonb(NEW.status)); END IF;
  IF NEW.value IS DISTINCT FROM OLD.value THEN PERFORM public._log_change('contract', NEW.id, 'value', to_jsonb(OLD.value), to_jsonb(NEW.value)); material_changed := true; END IF;
  IF NEW.start_date IS DISTINCT FROM OLD.start_date THEN PERFORM public._log_change('contract', NEW.id, 'start_date', to_jsonb(OLD.start_date), to_jsonb(NEW.start_date)); END IF;
  IF NEW.end_date IS DISTINCT FROM OLD.end_date THEN PERFORM public._log_change('contract', NEW.id, 'end_date', to_jsonb(OLD.end_date), to_jsonb(NEW.end_date)); END IF;
  IF NEW.payment_terms IS DISTINCT FROM OLD.payment_terms THEN PERFORM public._log_change('contract', NEW.id, 'payment_terms', to_jsonb(OLD.payment_terms), to_jsonb(NEW.payment_terms)); material_changed := true; END IF;
  IF NEW.scope IS DISTINCT FROM OLD.scope THEN PERFORM public._log_change('contract', NEW.id, 'scope', to_jsonb(OLD.scope), to_jsonb(NEW.scope)); material_changed := true; END IF;
  IF NEW.signed_on IS DISTINCT FROM OLD.signed_on THEN PERFORM public._log_change('contract', NEW.id, 'signed_on', to_jsonb(OLD.signed_on), to_jsonb(NEW.signed_on)); END IF;
  IF material_changed AND OLD.approval_status = 'approved' AND NEW.approval_status = OLD.approval_status THEN
    NEW.approval_status := 'draft';
    PERFORM public._log_change('contract', NEW.id, 'approval_status', to_jsonb('approved'::text), to_jsonb('draft (invalidated by edit)'::text));
  END IF;
  RETURN NEW;
END;$$;

DROP TRIGGER IF EXISTS trg_contracts_audit ON public.contracts;
CREATE TRIGGER trg_contracts_audit BEFORE UPDATE ON public.contracts
  FOR EACH ROW EXECUTE FUNCTION public.contracts_audit_diff();
