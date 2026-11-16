
REVOKE EXECUTE ON FUNCTION public.notify_users(uuid[],text,text,text,text,text,text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_role(app_role,text,text,text,text,text,text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_leave_request_new() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_leave_request_decision() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_indent_new() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_vinv_variance() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_rabill_new() FROM PUBLIC, anon, authenticated;
