
-- 1. Tighten approval_requests / approval_actions write policies
DROP POLICY IF EXISTS "ar_w" ON public.approval_requests;
CREATE POLICY "ar_insert" ON public.approval_requests
  FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts','hr','project_manager','purchase_manager']::public.app_role[]));
CREATE POLICY "ar_update" ON public.approval_requests
  FOR UPDATE TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts','hr','project_manager','purchase_manager']::public.app_role[]));
CREATE POLICY "ar_delete" ON public.approval_requests
  FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "aa_w" ON public.approval_actions;
CREATE POLICY "aa_insert" ON public.approval_actions
  FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts','hr','project_manager','purchase_manager']::public.app_role[]));
CREATE POLICY "aa_update" ON public.approval_actions
  FOR UPDATE TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts','hr','project_manager','purchase_manager']::public.app_role[]));
CREATE POLICY "aa_delete" ON public.approval_actions
  FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()));

-- 2. Revoke EXECUTE on trigger-only SECURITY DEFINER functions
REVOKE EXECUTE ON FUNCTION public.apply_stock_movement() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.auto_post_grn_line_to_stock() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.log_procurement_audit() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.rollup_po_received_qty() FROM PUBLIC, anon, authenticated;

-- 3. Avatars bucket: prevent listing (keep direct-URL reads working)
DROP POLICY IF EXISTS "avatars_public_read" ON storage.objects;
-- Allow only the owner to list their folder; public/anon may still fetch known URLs via the public bucket setting
CREATE POLICY "avatars_owner_list" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]);
