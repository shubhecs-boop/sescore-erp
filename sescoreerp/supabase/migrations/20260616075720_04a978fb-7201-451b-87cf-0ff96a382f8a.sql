
-- 1) Prevent non-admins changing their profile's company_id
CREATE OR REPLACE FUNCTION public.prevent_profile_tenant_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.company_id IS DISTINCT FROM OLD.company_id AND NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Changing company_id is not allowed' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_prevent_profile_tenant_change ON public.profiles;
CREATE TRIGGER trg_prevent_profile_tenant_change
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.prevent_profile_tenant_change();

-- 2) Drop manager-row-read on employees (PII exposure). HR/Admin/Accounts still read all; employee reads self.
DROP POLICY IF EXISTS emp_read_manager ON public.employees;

-- 3) vendor_kyc_docs: restrict SELECT
DROP POLICY IF EXISTS vkd_r ON public.vendor_kyc_docs;
CREATE POLICY vkd_r ON public.vendor_kyc_docs FOR SELECT
USING (
  public.has_any_role(auth.uid(),
    ARRAY['super_admin','admin','purchase_manager','accounts','tender_manager']::public.app_role[])
  OR vendor_id = public.vendor_for_user(auth.uid())
);

-- 4) vendor_oem_auth: restrict SELECT
DROP POLICY IF EXISTS voem_r ON public.vendor_oem_auth;
CREATE POLICY voem_r ON public.vendor_oem_auth FOR SELECT
USING (
  public.has_any_role(auth.uid(),
    ARRAY['super_admin','admin','purchase_manager','accounts','tender_manager']::public.app_role[])
  OR vendor_id = public.vendor_for_user(auth.uid())
);

-- 5) ai_suggestions: system-owned (user_id IS NULL) only visible to admins
DROP POLICY IF EXISTS "ai_sugg read" ON public.ai_suggestions;
CREATE POLICY "ai_sugg read" ON public.ai_suggestions FOR SELECT
USING (
  user_id = auth.uid()
  OR (user_id IS NULL AND public.is_admin(auth.uid()))
  OR public.has_any_role(auth.uid(), ARRAY['super_admin','admin']::public.app_role[])
);
