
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
  v_recipients := COALESCE(NEW.notify_emails, '{}'::text[]);

  SELECT value INTO v_globals
  FROM public.branding_settings
  WHERE key = 'tender_notify_emails';

  IF v_globals IS NOT NULL AND length(trim(v_globals)) > 0 THEN
    v_recipients := v_recipients || regexp_split_to_array(
      regexp_replace(v_globals, '\s+', '', 'g'),
      ','
    );
  END IF;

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
      NEW.assigned_to,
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
