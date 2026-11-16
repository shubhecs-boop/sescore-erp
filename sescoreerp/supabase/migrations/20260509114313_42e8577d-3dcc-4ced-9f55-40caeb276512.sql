-- =========================================================
-- Replace silent invalidation with hard locks for approved quotes/contracts
-- =========================================================

-- Quotations: enforce lock on critical fields when approved
CREATE OR REPLACE FUNCTION public.quotations_audit_diff()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  material_changed boolean := false;
  is_unlock boolean := false;
BEGIN
  -- Detect material changes
  IF NEW.title IS DISTINCT FROM OLD.title THEN material_changed := true; END IF;
  IF NEW.total IS DISTINCT FROM OLD.total THEN material_changed := true; END IF;
  IF NEW.subtotal IS DISTINCT FROM OLD.subtotal THEN material_changed := true; END IF;
  IF NEW.tax_amount IS DISTINCT FROM OLD.tax_amount THEN material_changed := true; END IF;
  IF NEW.valid_until IS DISTINCT FROM OLD.valid_until THEN material_changed := true; END IF;
  IF NEW.quote_date IS DISTINCT FROM OLD.quote_date THEN material_changed := true; END IF;
  IF NEW.terms IS DISTINCT FROM OLD.terms THEN material_changed := true; END IF;
  IF NEW.client_id IS DISTINCT FROM OLD.client_id THEN material_changed := true; END IF;
  IF NEW.lead_id IS DISTINCT FROM OLD.lead_id THEN material_changed := true; END IF;
  IF NEW.tender_id IS DISTINCT FROM OLD.tender_id THEN material_changed := true; END IF;

  is_unlock := (OLD.approval_status = 'approved' AND NEW.approval_status = 'draft');

  -- Hard lock: block material edits while approved unless caller is unlocking
  IF OLD.approval_status = 'approved'
     AND NEW.approval_status = 'approved'
     AND material_changed THEN
    RAISE EXCEPTION 'Quotation is approved and locked. Unlock it (move to draft) before editing critical fields.'
      USING ERRCODE = 'check_violation';
  END IF;

  -- Log status changes (including the unlock event)
  IF NEW.approval_status IS DISTINCT FROM OLD.approval_status THEN
    PERFORM public._log_change('quote', NEW.id, 'approval_status',
      to_jsonb(OLD.approval_status), to_jsonb(NEW.approval_status));
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    PERFORM public._log_change('quote', NEW.id, 'status', to_jsonb(OLD.status), to_jsonb(NEW.status));
  END IF;

  -- Per-field change log (only when editing is permitted)
  IF NEW.title IS DISTINCT FROM OLD.title THEN PERFORM public._log_change('quote', NEW.id, 'title', to_jsonb(OLD.title), to_jsonb(NEW.title)); END IF;
  IF NEW.total IS DISTINCT FROM OLD.total THEN PERFORM public._log_change('quote', NEW.id, 'total', to_jsonb(OLD.total), to_jsonb(NEW.total)); END IF;
  IF NEW.valid_until IS DISTINCT FROM OLD.valid_until THEN PERFORM public._log_change('quote', NEW.id, 'valid_until', to_jsonb(OLD.valid_until), to_jsonb(NEW.valid_until)); END IF;
  IF NEW.terms IS DISTINCT FROM OLD.terms THEN PERFORM public._log_change('quote', NEW.id, 'terms', to_jsonb(OLD.terms), to_jsonb(NEW.terms)); END IF;
  IF NEW.notes IS DISTINCT FROM OLD.notes THEN PERFORM public._log_change('quote', NEW.id, 'notes', to_jsonb(OLD.notes), to_jsonb(NEW.notes)); END IF;

  RETURN NEW;
END;
$function$;

-- Contracts: enforce lock on critical fields when approved
CREATE OR REPLACE FUNCTION public.contracts_audit_diff()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  material_changed boolean := false;
  is_unlock boolean := false;
BEGIN
  IF NEW.title IS DISTINCT FROM OLD.title THEN material_changed := true; END IF;
  IF NEW.value IS DISTINCT FROM OLD.value THEN material_changed := true; END IF;
  IF NEW.start_date IS DISTINCT FROM OLD.start_date THEN material_changed := true; END IF;
  IF NEW.end_date IS DISTINCT FROM OLD.end_date THEN material_changed := true; END IF;
  IF NEW.payment_terms IS DISTINCT FROM OLD.payment_terms THEN material_changed := true; END IF;
  IF NEW.scope IS DISTINCT FROM OLD.scope THEN material_changed := true; END IF;
  IF NEW.signed_on IS DISTINCT FROM OLD.signed_on THEN material_changed := true; END IF;
  IF NEW.client_id IS DISTINCT FROM OLD.client_id THEN material_changed := true; END IF;
  IF NEW.project_id IS DISTINCT FROM OLD.project_id THEN material_changed := true; END IF;
  IF NEW.quotation_id IS DISTINCT FROM OLD.quotation_id THEN material_changed := true; END IF;

  is_unlock := (OLD.approval_status = 'approved' AND NEW.approval_status = 'draft');

  IF OLD.approval_status = 'approved'
     AND NEW.approval_status = 'approved'
     AND material_changed THEN
    RAISE EXCEPTION 'Contract is approved and locked. Unlock it (move to draft) before editing critical fields.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.approval_status IS DISTINCT FROM OLD.approval_status THEN
    PERFORM public._log_change('contract', NEW.id, 'approval_status',
      to_jsonb(OLD.approval_status), to_jsonb(NEW.approval_status));
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN PERFORM public._log_change('contract', NEW.id, 'status', to_jsonb(OLD.status), to_jsonb(NEW.status)); END IF;
  IF NEW.title IS DISTINCT FROM OLD.title THEN PERFORM public._log_change('contract', NEW.id, 'title', to_jsonb(OLD.title), to_jsonb(NEW.title)); END IF;
  IF NEW.value IS DISTINCT FROM OLD.value THEN PERFORM public._log_change('contract', NEW.id, 'value', to_jsonb(OLD.value), to_jsonb(NEW.value)); END IF;
  IF NEW.start_date IS DISTINCT FROM OLD.start_date THEN PERFORM public._log_change('contract', NEW.id, 'start_date', to_jsonb(OLD.start_date), to_jsonb(NEW.start_date)); END IF;
  IF NEW.end_date IS DISTINCT FROM OLD.end_date THEN PERFORM public._log_change('contract', NEW.id, 'end_date', to_jsonb(OLD.end_date), to_jsonb(NEW.end_date)); END IF;
  IF NEW.payment_terms IS DISTINCT FROM OLD.payment_terms THEN PERFORM public._log_change('contract', NEW.id, 'payment_terms', to_jsonb(OLD.payment_terms), to_jsonb(NEW.payment_terms)); END IF;
  IF NEW.scope IS DISTINCT FROM OLD.scope THEN PERFORM public._log_change('contract', NEW.id, 'scope', to_jsonb(OLD.scope), to_jsonb(NEW.scope)); END IF;
  IF NEW.signed_on IS DISTINCT FROM OLD.signed_on THEN PERFORM public._log_change('contract', NEW.id, 'signed_on', to_jsonb(OLD.signed_on), to_jsonb(NEW.signed_on)); END IF;

  RETURN NEW;
END;
$function$;

-- Block any DML on quotation_lines while parent quote is approved
CREATE OR REPLACE FUNCTION public.quotation_lines_lock()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE _qid uuid; _appr text;
BEGIN
  _qid := COALESCE(NEW.quotation_id, OLD.quotation_id);
  IF _qid IS NULL THEN RETURN COALESCE(NEW, OLD); END IF;
  SELECT approval_status INTO _appr FROM public.quotations WHERE id = _qid;
  IF _appr = 'approved' THEN
    RAISE EXCEPTION 'Quotation is approved and locked. Unlock it before editing line items.'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$function$;

DROP TRIGGER IF EXISTS quotation_lines_lock_trg ON public.quotation_lines;
CREATE TRIGGER quotation_lines_lock_trg
  BEFORE INSERT OR UPDATE OR DELETE ON public.quotation_lines
  FOR EACH ROW EXECUTE FUNCTION public.quotation_lines_lock();
