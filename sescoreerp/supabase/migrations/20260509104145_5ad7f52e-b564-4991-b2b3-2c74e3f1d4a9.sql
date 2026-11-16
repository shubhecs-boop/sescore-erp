-- Auto-numbering + attachments + geotag for RFIs
ALTER TABLE public.rfis
  ADD COLUMN IF NOT EXISTS attachments text[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS location_lat double precision,
  ADD COLUMN IF NOT EXISTS location_lng double precision,
  ADD COLUMN IF NOT EXISTS priority text DEFAULT 'medium';

CREATE OR REPLACE FUNCTION public.rfi_set_no()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE n bigint;
BEGIN
  IF NEW.rfi_no IS NULL OR NEW.rfi_no = '' THEN
    SELECT COUNT(*)+1 INTO n FROM public.rfis
      WHERE date_trunc('year', created_at) = date_trunc('year', now());
    NEW.rfi_no := 'RFI-' || to_char(now(),'YYYY') || '-' || lpad(n::text, 5, '0');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_rfi_set_no ON public.rfis;
CREATE TRIGGER trg_rfi_set_no
BEFORE INSERT ON public.rfis
FOR EACH ROW EXECUTE FUNCTION public.rfi_set_no();

-- Notify project managers when RFI is raised
CREATE OR REPLACE FUNCTION public.notify_rfi_new()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.notify_role('project_manager'::app_role, 'rfi.new',
    'New RFI: ' || COALESCE(NEW.rfi_no, NEW.subject),
    LEFT(COALESCE(NEW.body,''), 200),
    '/field/rfis', 'rfis', NEW.id::text);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_rfi_notify_new ON public.rfis;
CREATE TRIGGER trg_rfi_notify_new
AFTER INSERT ON public.rfis
FOR EACH ROW EXECUTE FUNCTION public.notify_rfi_new();