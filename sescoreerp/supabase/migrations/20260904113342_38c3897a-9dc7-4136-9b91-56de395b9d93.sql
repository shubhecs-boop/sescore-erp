DROP POLICY IF EXISTS "perm_overrides_read_admin" ON public.role_permission_overrides;
CREATE POLICY "perm_overrides_read_own_roles"
ON public.role_permission_overrides
FOR SELECT
TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR public.has_role(auth.uid(), 'super_admin'::app_role)
  OR public.has_role(auth.uid(), role)
);