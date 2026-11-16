-- 1) audit_log: forbid client-side inserts; rely on SECURITY DEFINER triggers/RPCs
DROP POLICY IF EXISTS audit_authenticated_insert ON public.audit_log;

-- 2) rfqs: vendor users only see RFQs they were invited to (have an rfq_responses row)
DROP POLICY IF EXISTS rfqs_vendor_read ON public.rfqs;
CREATE POLICY rfqs_vendor_read ON public.rfqs
  FOR SELECT TO authenticated
  USING (
    is_vendor_user(auth.uid())
    AND status = ANY (ARRAY['open','published','sent'])
    AND EXISTS (
      SELECT 1 FROM public.rfq_responses rr
      WHERE rr.rfq_id = rfqs.id
        AND rr.vendor_id = vendor_for_user(auth.uid())
    )
  );

-- 3) Re-bind sensitive policies from {public} to {authenticated}
ALTER POLICY vkd_r ON public.vendor_kyc_docs TO authenticated;
ALTER POLICY voem_r ON public.vendor_oem_auth TO authenticated;
ALTER POLICY "ai_sugg read" ON public.ai_suggestions TO authenticated;
ALTER POLICY perm_overrides_read_authenticated ON public.role_permission_overrides TO authenticated;

ALTER POLICY "View conversations: members or super admin" ON public.chat_conversations TO authenticated;
ALTER POLICY "Create direct chat: any signed-in" ON public.chat_conversations TO authenticated;
ALTER POLICY "Update conversation: chat admins or super admin" ON public.chat_conversations TO authenticated;
ALTER POLICY "Delete conversation: super admin" ON public.chat_conversations TO authenticated;

ALTER POLICY "View members: same conv members or super admin" ON public.chat_members TO authenticated;
ALTER POLICY "Add members: chat admins, super admin, or self-add by creator" ON public.chat_members TO authenticated;
ALTER POLICY "Update own member row" ON public.chat_members TO authenticated;
ALTER POLICY "Remove members: chat admins, super admin, or self" ON public.chat_members TO authenticated;

ALTER POLICY "View messages: members or super admin" ON public.chat_messages TO authenticated;
ALTER POLICY "Send message: any conv member" ON public.chat_messages TO authenticated;
ALTER POLICY "Edit own message within 15 min, or super admin" ON public.chat_messages TO authenticated;
ALTER POLICY "Delete own message, or super admin" ON public.chat_messages TO authenticated;
