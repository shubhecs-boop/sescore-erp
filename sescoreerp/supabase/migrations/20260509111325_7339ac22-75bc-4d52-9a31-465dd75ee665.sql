CREATE OR REPLACE FUNCTION public.list_portal_credential_audit(_portal_id uuid, _limit integer DEFAULT 20)
RETURNS TABLE(action text, actor_id uuid, actor_name text, created_at timestamptz, details jsonb)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.has_any_role(auth.uid(),
    ARRAY['super_admin','admin','tender_manager']::public.app_role[]) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;
  RETURN QUERY
    SELECT a.action,
           a.user_id,
           p.full_name,
           a.created_at,
           a.details
    FROM public.audit_log a
    LEFT JOIN public.profiles p ON p.id = a.user_id
    WHERE a.table_name = 'tender_portal_credentials'
      AND a.record_id = _portal_id::text
    ORDER BY a.created_at DESC
    LIMIT _limit;
END;
$$;