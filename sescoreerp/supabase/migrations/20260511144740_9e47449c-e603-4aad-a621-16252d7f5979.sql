
revoke execute on function public.enqueue_notification(uuid,text,text,text,text,text,jsonb,smallint,timestamptz,text,text) from public, anon;
revoke execute on function public.claim_pending_notifications(int,text) from public, anon;
revoke execute on function public.mark_notification_sent(uuid,text,text) from public, anon;
revoke execute on function public.mark_notification_failed(uuid,text) from public, anon;
revoke execute on function public.start_workflow(text,text,text,jsonb) from public, anon;
revoke execute on function public.advance_workflow(uuid,text,text) from public, anon;
revoke execute on function public.escalate_workflows() from public, anon;

grant execute on function public.start_workflow(text,text,text,jsonb)   to authenticated;
grant execute on function public.advance_workflow(uuid,text,text)       to authenticated;

-- claim/mark/enqueue/escalate are server-side only (service role bypasses grants)
