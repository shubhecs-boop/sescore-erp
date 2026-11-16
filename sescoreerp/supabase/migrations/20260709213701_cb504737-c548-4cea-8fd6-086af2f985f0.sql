
-- 1) role_permission_overrides: restrict SELECT to admin/super_admin
DROP POLICY IF EXISTS "perm_overrides_read_authenticated" ON public.role_permission_overrides;
CREATE POLICY "perm_overrides_read_admin"
ON public.role_permission_overrides
FOR SELECT
TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR public.has_role(auth.uid(), 'super_admin'::app_role)
);

-- 2) documents storage: tighten by company scope via linked documents row
DROP POLICY IF EXISTS "documents_read_scoped" ON storage.objects;
CREATE POLICY "documents_read_scoped"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'documents' AND (
    owner = auth.uid()
    OR public.is_super_admin(auth.uid())
    OR public.is_global_viewer()
    OR EXISTS (
      SELECT 1
      FROM public.documents d
      WHERE (d.file_url = storage.objects.name OR d.file_url LIKE '%' || storage.objects.name)
        AND d.company_id = public.current_company_id()
    )
  )
);

-- 3) chat-media: allow uploader to update/delete their own file
DROP POLICY IF EXISTS "Chat media update: owner" ON storage.objects;
CREATE POLICY "Chat media update: owner"
ON storage.objects
FOR UPDATE
TO authenticated
USING (bucket_id = 'chat-media' AND owner = auth.uid())
WITH CHECK (bucket_id = 'chat-media' AND owner = auth.uid());

DROP POLICY IF EXISTS "Chat media delete: super admin" ON storage.objects;
DROP POLICY IF EXISTS "Chat media delete: owner or super admin" ON storage.objects;
CREATE POLICY "Chat media delete: owner or super admin"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'chat-media' AND (
    owner = auth.uid()
    OR public.is_super_admin(auth.uid())
  )
);
