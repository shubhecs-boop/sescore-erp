
-- ============================================================
-- Tighten SELECT policies on sensitive tables
-- ============================================================

-- employees: replace blanket emp_read_all
DROP POLICY IF EXISTS emp_read_all ON public.employees;

CREATE POLICY emp_read_self ON public.employees
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY emp_read_priv ON public.employees
  FOR SELECT TO authenticated
  USING (
    public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr','accounts']::app_role[])
  );

CREATE POLICY emp_read_manager ON public.employees
  FOR SELECT TO authenticated
  USING (
    reporting_manager_id IN (
      SELECT id FROM public.employees WHERE user_id = auth.uid()
    )
  );

-- vendors
DROP POLICY IF EXISTS vendors_read_all ON public.vendors;
CREATE POLICY vendors_read_priv ON public.vendors
  FOR SELECT TO authenticated
  USING (
    public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts','purchase_manager','project_manager','store_keeper','tender_manager']::app_role[])
  );

-- clients
DROP POLICY IF EXISTS clients_read_all ON public.clients;
CREATE POLICY clients_read_priv ON public.clients
  FOR SELECT TO authenticated
  USING (
    public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts','project_manager','tender_manager','hr']::app_role[])
  );

-- tds_entries
DROP POLICY IF EXISTS tds_r ON public.tds_entries;
CREATE POLICY tds_r_priv ON public.tds_entries
  FOR SELECT TO authenticated
  USING (
    public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts']::app_role[])
  );

-- leads
DROP POLICY IF EXISTS leads_r ON public.leads;
CREATE POLICY leads_r_priv ON public.leads
  FOR SELECT TO authenticated
  USING (
    public.has_any_role(auth.uid(), ARRAY['super_admin','admin','tender_manager']::app_role[])
  );

-- oems
DROP POLICY IF EXISTS oems_r ON public.oems;
CREATE POLICY oems_r_priv ON public.oems
  FOR SELECT TO authenticated
  USING (
    public.has_any_role(auth.uid(), ARRAY['super_admin','admin','purchase_manager','tender_manager']::app_role[])
  );

-- consultants
DROP POLICY IF EXISTS cons_r ON public.consultants;
CREATE POLICY cons_r_priv ON public.consultants
  FOR SELECT TO authenticated
  USING (
    public.has_any_role(auth.uid(), ARRAY['super_admin','admin','purchase_manager','tender_manager']::app_role[])
  );

-- ============================================================
-- Realtime broadcast/presence: explicit deny for non-admins
-- ============================================================
-- RLS already enabled. Add an explicit admin-only allow policy
-- so the linter sees policies present. postgres_changes
-- subscriptions are unaffected (they use source-table RLS).
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='realtime' AND tablename='messages' AND policyname='admins_only_realtime_msgs'
  ) THEN
    EXECUTE $p$
      CREATE POLICY admins_only_realtime_msgs ON realtime.messages
        FOR ALL TO authenticated
        USING (public.is_admin(auth.uid()))
        WITH CHECK (public.is_admin(auth.uid()))
    $p$;
  END IF;
END $$;

-- ============================================================
-- Avatars bucket: make private + restrict reads
-- ============================================================
UPDATE storage.buckets SET public = false WHERE id = 'avatars';

DROP POLICY IF EXISTS "avatars_public_read" ON storage.objects;
DROP POLICY IF EXISTS "Avatars are publicly accessible" ON storage.objects;

CREATE POLICY "avatars_owner_read" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'avatars' AND (
      auth.uid()::text = (storage.foldername(name))[1]
      OR public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr']::app_role[])
    )
  );

CREATE POLICY "avatars_owner_write" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "avatars_owner_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "avatars_owner_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]
  );
