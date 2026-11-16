
-- Singleton config table (passphrase + future settings) -- never exposed via PostgREST
CREATE TABLE IF NOT EXISTS public.app_config (
  key text PRIMARY KEY,
  value text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.app_config ENABLE ROW LEVEL SECURITY;
-- no policies => no direct access; only SECURITY DEFINER funcs read it
REVOKE ALL ON public.app_config FROM anon, authenticated;

-- Bootstrap encryption passphrase
INSERT INTO public.app_config(key,value)
VALUES ('portal_vault_passphrase', encode(gen_random_bytes(32),'hex'))
ON CONFLICT (key) DO NOTHING;

-- Credentials table (encrypted at rest)
CREATE TABLE IF NOT EXISTS public.tender_portal_credentials (
  portal_id uuid PRIMARY KEY REFERENCES public.tender_portals(id) ON DELETE CASCADE,
  username text NOT NULL,
  password_enc bytea NOT NULL,
  notes text,
  last_rotated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  updated_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.tender_portal_credentials ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tender_portal_credentials FROM anon, authenticated;
-- (no policies => only SECURITY DEFINER functions can touch it)

CREATE TRIGGER trg_tpc_updated BEFORE UPDATE ON public.tender_portal_credentials
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Helper: read passphrase
CREATE OR REPLACE FUNCTION public._portal_passphrase()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT value FROM public.app_config WHERE key = 'portal_vault_passphrase'
$$;

-- WRITE: set credential
CREATE OR REPLACE FUNCTION public.set_portal_credential(
  _portal_id uuid, _username text, _password text, _notes text DEFAULT NULL
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE pass text;
BEGIN
  IF NOT public.has_any_role(auth.uid(),
    ARRAY['super_admin','admin','tender_manager']::public.app_role[]) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;
  pass := public._portal_passphrase();
  INSERT INTO public.tender_portal_credentials(
    portal_id, username, password_enc, notes, created_by, updated_by, last_rotated_at
  ) VALUES (
    _portal_id, _username,
    pgp_sym_encrypt(_password, pass),
    _notes, auth.uid(), auth.uid(), now()
  )
  ON CONFLICT (portal_id) DO UPDATE SET
    username = EXCLUDED.username,
    password_enc = EXCLUDED.password_enc,
    notes = EXCLUDED.notes,
    updated_by = auth.uid(),
    last_rotated_at = now();

  INSERT INTO public.audit_log(user_id, action, table_name, record_id, details)
  VALUES (auth.uid(), 'CREDENTIAL_WRITE', 'tender_portal_credentials',
          _portal_id::text, jsonb_build_object('username', _username));
END;
$$;

-- READ: reveal credential (audit-logged)
CREATE OR REPLACE FUNCTION public.get_portal_credential(_portal_id uuid)
RETURNS TABLE(username text, password text, notes text, last_rotated_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE pass text;
BEGIN
  IF NOT public.has_any_role(auth.uid(),
    ARRAY['super_admin','admin','tender_manager']::public.app_role[]) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;
  pass := public._portal_passphrase();
  INSERT INTO public.audit_log(user_id, action, table_name, record_id, details)
  VALUES (auth.uid(), 'CREDENTIAL_REVEAL', 'tender_portal_credentials',
          _portal_id::text, NULL);
  RETURN QUERY
    SELECT c.username,
           pgp_sym_decrypt(c.password_enc, pass)::text,
           c.notes,
           c.last_rotated_at
    FROM public.tender_portal_credentials c
    WHERE c.portal_id = _portal_id;
END;
$$;

-- LIST: which portals have a credential stored (no password leak)
CREATE OR REPLACE FUNCTION public.list_portal_credentials()
RETURNS TABLE(portal_id uuid, username text, notes text, last_rotated_at timestamptz, updated_by uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_any_role(auth.uid(),
    ARRAY['super_admin','admin','tender_manager']::public.app_role[]) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;
  RETURN QUERY
    SELECT c.portal_id, c.username, c.notes, c.last_rotated_at, c.updated_by
    FROM public.tender_portal_credentials c;
END;
$$;

-- DELETE: remove credential
CREATE OR REPLACE FUNCTION public.delete_portal_credential(_portal_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_any_role(auth.uid(),
    ARRAY['super_admin','admin','tender_manager']::public.app_role[]) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;
  DELETE FROM public.tender_portal_credentials WHERE portal_id = _portal_id;
  INSERT INTO public.audit_log(user_id, action, table_name, record_id, details)
  VALUES (auth.uid(), 'CREDENTIAL_DELETE', 'tender_portal_credentials',
          _portal_id::text, NULL);
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_portal_credential(uuid,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_portal_credential(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_portal_credentials() TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_portal_credential(uuid) TO authenticated;
