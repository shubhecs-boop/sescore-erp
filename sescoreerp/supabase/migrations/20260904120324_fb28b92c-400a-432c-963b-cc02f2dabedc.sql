CREATE OR REPLACE FUNCTION public.is_invited_bidder(_tender_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.tender_bid_invites i
    WHERE i.tender_id = _tender_id
      AND i.vendor_id = public.vendor_for_user(auth.uid())
  );
$$;

REVOKE ALL ON FUNCTION public.is_invited_bidder(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_invited_bidder(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS tbp_vendor_insert ON public.tender_bid_proposals;
CREATE POLICY tbp_vendor_insert ON public.tender_bid_proposals
  FOR INSERT TO authenticated
  WITH CHECK (
    vendor_id = public.vendor_for_user(auth.uid())
    AND public.is_invited_bidder(tender_id)
  );