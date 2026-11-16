
-- 1. Backfill orphan tenders to Default Company
UPDATE public.tenders
SET company_id = (SELECT id FROM public.companies WHERE name = 'Default Company' LIMIT 1)
WHERE company_id IS NULL;

-- 2. Per-tender extra recipient list
ALTER TABLE public.tenders
  ADD COLUMN IF NOT EXISTS notify_emails text[] NOT NULL DEFAULT '{}'::text[];

-- 3. Allow system-queued emails without an internal user
ALTER TABLE public.notification_queue
  ALTER COLUMN user_id DROP NOT NULL;

-- 4. Seed branding defaults (idempotent)
INSERT INTO public.branding_settings (key, value) VALUES
  ('app_name',      'SESCORE ERP'),
  ('logo_url',      '/ses-logo-dark.png'),
  ('favicon_url',   '/favicon.ico'),
  ('primary_color', '#E1252B'),
  ('accent_color',  '#2B2B2D'),
  ('support_email', 'support@sesprojects.com'),
  ('support_phone', ''),
  ('footer_text',   '© ' || EXTRACT(YEAR FROM now())::text || ' SES Projects Pvt Ltd'),
  ('tagline',       'One platform. Every department.'),
  ('tender_notify_emails', '')
ON CONFLICT (key) DO NOTHING;

-- 5. Trigger: enqueue email on new tender to recipients (per-tender + global default)
CREATE OR REPLACE FUNCTION public.notify_new_tender_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
  v_globals text;
  v_recipients text[];
  v_subject text;
  v_link text;
BEGIN
  -- Per-tender recipients
  v_recipients := COALESCE(NEW.notify_emails, '{}'::text[]);

  -- Global default recipients from branding_settings
  SELECT value INTO v_globals
  FROM public.branding_settings
  WHERE key = 'tender_notify_emails';

  IF v_globals IS NOT NULL AND length(trim(v_globals)) > 0 THEN
    v_recipients := v_recipients || regexp_split_to_array(
      regexp_replace(v_globals, '\s+', '', 'g'),
      ','
    );
  END IF;

  -- Dedupe and skip blanks
  SELECT array_agg(DISTINCT e) INTO v_recipients
  FROM unnest(v_recipients) e
  WHERE e IS NOT NULL AND e <> '' AND e ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$';

  IF v_recipients IS NULL OR array_length(v_recipients, 1) IS NULL THEN
    RETURN NEW;
  END IF;

  v_subject := 'New tender: ' || COALESCE(NEW.title, '(untitled)');
  v_link := '/tenders/' || NEW.id::text;

  FOREACH v_email IN ARRAY v_recipients LOOP
    INSERT INTO public.notification_queue
      (user_id, channel, priority, template, subject, body, link, payload, related_table, related_id)
    VALUES (
      NEW.created_by,
      'email',
      3,
      'tender-update',
      v_subject,
      'A new tender has been added: ' || COALESCE(NEW.title, '') ||
        CASE WHEN NEW.tender_no_external IS NOT NULL
             THEN ' (#' || NEW.tender_no_external || ')' ELSE '' END ||
        CASE WHEN NEW.submission_deadline IS NOT NULL
             THEN '. Closes ' || to_char(NEW.submission_deadline, 'DD Mon YYYY HH24:MI') ELSE '' END,
      v_link,
      jsonb_build_object(
        'email', v_email,
        'tender_id', NEW.id,
        'title', NEW.title,
        'tender_no', NEW.tender_no_external,
        'portal', NEW.portal,
        'state', NEW.state,
        'deadline', NEW.submission_deadline
      ),
      'tenders',
      NEW.id::text
    );
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_new_tender_email ON public.tenders;
CREATE TRIGGER trg_notify_new_tender_email
AFTER INSERT ON public.tenders
FOR EACH ROW
EXECUTE FUNCTION public.notify_new_tender_email();
