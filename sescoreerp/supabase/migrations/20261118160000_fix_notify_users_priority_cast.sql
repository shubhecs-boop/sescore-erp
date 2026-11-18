-- notify_users passed priority as the integer literal 5, but enqueue_notification's
-- priority parameter is smallint. Postgres does not pick a function through an
-- integer -> smallint cast, so every call failed with "function ... does not exist"
-- and no in-app notification was ever created. Same body, explicit cast.
CREATE OR REPLACE FUNCTION public.notify_users(_user_ids uuid[], _type text, _title text, _body text DEFAULT NULL::text, _link text DEFAULT NULL::text, _related_table text DEFAULT NULL::text, _related_id text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare _uid uuid;
        _email text;
begin
  foreach _uid in array _user_ids loop
    -- in-app row (existing behaviour)
    insert into public.notifications (user_id, type, title, body, link, related_table, related_id)
    values (_uid, _type, _title, _body, _link, _related_table, _related_id);

    -- enqueue email if user has one
    select email into _email from auth.users where id = _uid;
    if _email is not null then
      perform public.enqueue_notification(
        _uid, 'email', _title, coalesce(_body,_title), _link, _type,
        jsonb_build_object('email', _email, 'type', _type),
        5::smallint, now(), _related_table, _related_id
      );
    end if;
  end loop;
end $function$;
