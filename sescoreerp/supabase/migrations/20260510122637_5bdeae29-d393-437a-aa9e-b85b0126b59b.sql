
REVOKE EXECUTE ON FUNCTION public.assert_action(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_login_throttled(text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.record_login_attempt(text, text, text, boolean, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.log_app_action(text, text, text, jsonb, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.rl_check(text, text, int, int) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.action_roles(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.tg_activity_log() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.assert_action(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.log_app_action(text, text, text, jsonb, text, text) TO authenticated;
-- is_login_throttled and record_login_attempt are called from server fns using service role; keep PUBLIC revoked.
GRANT EXECUTE ON FUNCTION public.is_login_throttled(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_login_attempt(text, text, text, boolean, text) TO anon, authenticated;
