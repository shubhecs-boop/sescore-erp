-- 1. Let the `admin` role write announcements and tender workflow templates.
--    The app treats admin and super_admin as always-allowed (rbac-matrix
--    ALWAYS_ALLOW, is_admin()), but these policies only listed super_admin, so
--    the Master Admin account hit "new row violates row-level security policy".

DROP POLICY IF EXISTS announcements_write_privileged ON public.announcements;
CREATE POLICY announcements_write_privileged ON public.announcements
  FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()) OR public.has_role(auth.uid(), 'director') OR public.has_role(auth.uid(), 'hr'))
  WITH CHECK (public.is_admin(auth.uid()) OR public.has_role(auth.uid(), 'director') OR public.has_role(auth.uid(), 'hr'));

DROP POLICY IF EXISTS wf_templates_write_privileged ON public.tender_workflow_templates;
CREATE POLICY wf_templates_write_privileged ON public.tender_workflow_templates
  FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()) OR public.has_role(auth.uid(), 'director') OR public.has_role(auth.uid(), 'tender_manager'))
  WITH CHECK (public.is_admin(auth.uid()) OR public.has_role(auth.uid(), 'director') OR public.has_role(auth.uid(), 'tender_manager'));

DROP POLICY IF EXISTS wf_template_steps_write_privileged ON public.tender_workflow_template_steps;
CREATE POLICY wf_template_steps_write_privileged ON public.tender_workflow_template_steps
  FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()) OR public.has_role(auth.uid(), 'director') OR public.has_role(auth.uid(), 'tender_manager'))
  WITH CHECK (public.is_admin(auth.uid()) OR public.has_role(auth.uid(), 'director') OR public.has_role(auth.uid(), 'tender_manager'));

-- 2. Give new staff logins a company.
--    handle_new_user created profiles with company_id NULL, and profile
--    visibility is scoped to the viewer's company, so staff created from
--    Admin -> Users could not see colleagues' names in chat or elsewhere.
--    The company now comes from app_metadata.company_id, which only the
--    service role can set (createUserAccount passes the admin's company).
--    Public sign-ups still get no company.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  user_count int;
  assigned_role public.app_role;
  assigned_company uuid;
BEGIN
  BEGIN
    assigned_company := NULLIF(NEW.raw_app_meta_data->>'company_id', '')::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    assigned_company := NULL;
  END;
  IF assigned_company IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.companies WHERE id = assigned_company) THEN
    assigned_company := NULL;
  END IF;

  INSERT INTO public.profiles (id, email, full_name, company_id)
  VALUES (NEW.id, NEW.email, COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email,'@',1)), assigned_company);

  SELECT count(*) INTO user_count FROM public.user_roles;
  IF user_count = 0 THEN
    assigned_role := 'super_admin';
  ELSE
    assigned_role := 'employee';
  END IF;

  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, assigned_role);
  RETURN NEW;
END;
$function$;

-- 3. Backfill staff profiles that were created without a company.
--    Only runs for single-company installs, and skips vendor and client logins.
DO $$
DECLARE
  only_company uuid;
BEGIN
  IF (SELECT count(*) FROM public.companies) = 1 THEN
    SELECT id INTO only_company FROM public.companies;
    -- prevent_profile_tenant_change blocks company edits unless auth.uid() is
    -- an admin; a migration has no auth.uid(), so pause it for this update.
    ALTER TABLE public.profiles DISABLE TRIGGER trg_prevent_profile_tenant_change;
    UPDATE public.profiles p
       SET company_id = only_company
     WHERE p.company_id IS NULL
       AND EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p.id)
       AND NOT EXISTS (
         SELECT 1 FROM public.user_roles r
          WHERE r.user_id = p.id AND r.role::text IN ('vendor', 'client')
       );
    ALTER TABLE public.profiles ENABLE TRIGGER trg_prevent_profile_tenant_change;
  END IF;
END $$;
