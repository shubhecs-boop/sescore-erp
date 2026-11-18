-- Security audit: two SECURITY DEFINER functions were executable by anonymous visitors.
--
-- escalate_tender_bid_slas() is the hourly pg_cron sweep (runs as postgres). Through the
-- public REST API anyone could call it repeatedly and spam escalation notifications.
REVOKE EXECUTE ON FUNCTION public.escalate_tender_bid_slas() FROM PUBLIC, anon, authenticated;

-- client_id_for(uuid) maps any user id to its client id. It is only needed by RLS policies
-- for signed-in users (complaints, client-ticket files).
REVOKE EXECUTE ON FUNCTION public.client_id_for(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.client_id_for(uuid) TO authenticated;
