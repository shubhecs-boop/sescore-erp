
-- Documents storage bucket for DMS uploads
INSERT INTO storage.buckets (id, name, public)
VALUES ('documents', 'documents', false)
ON CONFLICT (id) DO NOTHING;

-- Authenticated users can read documents
DROP POLICY IF EXISTS "documents_read_auth" ON storage.objects;
CREATE POLICY "documents_read_auth" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'documents');

-- Privileged roles can upload
DROP POLICY IF EXISTS "documents_insert_priv" ON storage.objects;
CREATE POLICY "documents_insert_priv" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'documents' AND (
      public.is_admin(auth.uid())
      OR public.has_any_role(auth.uid(), ARRAY['hr','tender_manager','project_manager','purchase_manager','accounts','store_keeper']::public.app_role[])
    )
  );

DROP POLICY IF EXISTS "documents_update_priv" ON storage.objects;
CREATE POLICY "documents_update_priv" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'documents' AND (
      public.is_admin(auth.uid())
      OR public.has_any_role(auth.uid(), ARRAY['hr','tender_manager','project_manager','purchase_manager','accounts','store_keeper']::public.app_role[])
    )
  );

DROP POLICY IF EXISTS "documents_delete_priv" ON storage.objects;
CREATE POLICY "documents_delete_priv" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'documents' AND (
      public.is_admin(auth.uid())
      OR public.has_role(auth.uid(), 'admin'::public.app_role)
    )
  );
