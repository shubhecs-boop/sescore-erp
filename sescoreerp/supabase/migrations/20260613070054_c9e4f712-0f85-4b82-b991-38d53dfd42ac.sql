-- 1) Remove the over-broad TDS read policy; rely on the restricted one
DROP POLICY IF EXISTS tds_r ON public.tds_entries;

-- 2) Tighten documents bucket SELECT: ownership or relevant staff role
DROP POLICY IF EXISTS "documents_read_auth" ON storage.objects;
CREATE POLICY "documents_read_scoped" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'documents' AND (
      owner = auth.uid()
      OR public.is_admin(auth.uid())
      OR public.has_any_role(auth.uid(), ARRAY[
        'admin'::app_role,
        'super_admin'::app_role,
        'hr'::app_role,
        'tender_manager'::app_role,
        'project_manager'::app_role,
        'purchase_manager'::app_role,
        'accounts'::app_role,
        'store_keeper'::app_role,
        'director'::app_role,
        'site_engineer'::app_role
      ])
    )
  );