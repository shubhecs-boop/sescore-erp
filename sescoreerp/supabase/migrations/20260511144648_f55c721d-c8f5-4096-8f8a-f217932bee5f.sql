
-- =====================================================================
-- Phase 2: Workflow engine + Notification queue
-- =====================================================================

-- ---------- 1. NOTIFICATION QUEUE ---------------------------------------
create table if not exists public.notification_queue (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  channel text not null check (channel in ('inapp','email','push','sms','whatsapp')),
  priority smallint not null default 5,           -- 1 high … 9 low
  status text not null default 'queued'
    check (status in ('queued','sending','sent','failed','cancelled')),
  template text,                                  -- e.g. 'tender-update'
  subject text,
  body text,
  link text,
  payload jsonb not null default '{}'::jsonb,     -- channel-specific data
  related_table text,
  related_id text,
  scheduled_at timestamptz not null default now(),
  attempts int not null default 0,
  max_attempts int not null default 5,
  last_error text,
  locked_at timestamptz,
  locked_by text,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_notif_queue_due
  on public.notification_queue (status, scheduled_at)
  where status in ('queued','sending');
create index if not exists idx_notif_queue_user
  on public.notification_queue (user_id, created_at desc);

alter table public.notification_queue enable row level security;

-- Admins see all; user sees own; no client writes (functions only)
create policy "notif_queue_admin_select"
  on public.notification_queue for select to authenticated
  using (public.has_any_role(auth.uid(), array['super_admin','admin']::app_role[]));
create policy "notif_queue_self_select"
  on public.notification_queue for select to authenticated
  using (user_id = auth.uid());

-- ---------- 2. DELIVERY RECEIPTS ---------------------------------------
create table if not exists public.notification_deliveries (
  id uuid primary key default gen_random_uuid(),
  queue_id uuid references public.notification_queue(id) on delete cascade,
  notification_id uuid references public.notifications(id) on delete set null,
  user_id uuid not null,
  channel text not null,
  status text not null check (status in ('sent','failed','read','clicked','bounced')),
  provider text,
  provider_message_id text,
  detail jsonb,
  occurred_at timestamptz not null default now()
);
create index if not exists idx_notif_deliv_user
  on public.notification_deliveries (user_id, occurred_at desc);
create index if not exists idx_notif_deliv_queue
  on public.notification_deliveries (queue_id);

alter table public.notification_deliveries enable row level security;
create policy "notif_deliv_admin_select"
  on public.notification_deliveries for select to authenticated
  using (public.has_any_role(auth.uid(), array['super_admin','admin']::app_role[]));
create policy "notif_deliv_self_select"
  on public.notification_deliveries for select to authenticated
  using (user_id = auth.uid());

-- ---------- 3. WORKFLOW ENGINE -----------------------------------------
create table if not exists public.workflow_definitions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,                      -- 'po_approval','leave_request',...
  name text not null,
  entity_type text not null,                      -- table or domain
  steps jsonb not null,                           -- ordered array of {role, sla_hours, action}
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workflow_instances (
  id uuid primary key default gen_random_uuid(),
  definition_id uuid not null references public.workflow_definitions(id),
  entity_type text not null,
  entity_id text not null,
  current_step int not null default 0,
  status text not null default 'pending'
    check (status in ('pending','approved','rejected','cancelled','escalated')),
  initiated_by uuid not null,
  context jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists idx_wf_inst_entity
  on public.workflow_instances (entity_type, entity_id);
create index if not exists idx_wf_inst_status
  on public.workflow_instances (status, started_at desc);

create table if not exists public.workflow_steps (
  id uuid primary key default gen_random_uuid(),
  instance_id uuid not null references public.workflow_instances(id) on delete cascade,
  step_index int not null,
  role text not null,
  assigned_to uuid,
  action text,                                    -- 'approve','reject','comment'
  decided_by uuid,
  decided_at timestamptz,
  comment text,
  due_at timestamptz,
  escalated boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_wf_steps_instance
  on public.workflow_steps (instance_id, step_index);
create index if not exists idx_wf_steps_due
  on public.workflow_steps (due_at)
  where decided_at is null;

create table if not exists public.escalation_rules (
  id uuid primary key default gen_random_uuid(),
  definition_code text not null,
  step_index int not null,
  after_hours int not null default 24,
  escalate_to_role text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.workflow_definitions enable row level security;
alter table public.workflow_instances   enable row level security;
alter table public.workflow_steps       enable row level security;
alter table public.escalation_rules     enable row level security;

create policy "wf_def_read"  on public.workflow_definitions for select to authenticated using (true);
create policy "wf_def_admin" on public.workflow_definitions for all    to authenticated
  using (public.has_any_role(auth.uid(), array['super_admin','admin']::app_role[]))
  with check (public.has_any_role(auth.uid(), array['super_admin','admin']::app_role[]));

create policy "wf_inst_read" on public.workflow_instances for select to authenticated
  using (
    initiated_by = auth.uid()
    or public.has_any_role(auth.uid(), array['super_admin','admin']::app_role[])
    or exists (select 1 from public.workflow_steps s
               where s.instance_id = workflow_instances.id and s.assigned_to = auth.uid())
  );

create policy "wf_steps_read" on public.workflow_steps for select to authenticated
  using (
    assigned_to = auth.uid()
    or decided_by = auth.uid()
    or public.has_any_role(auth.uid(), array['super_admin','admin']::app_role[])
  );

create policy "esc_rules_read"  on public.escalation_rules for select to authenticated using (true);
create policy "esc_rules_admin" on public.escalation_rules for all    to authenticated
  using (public.has_any_role(auth.uid(), array['super_admin','admin']::app_role[]))
  with check (public.has_any_role(auth.uid(), array['super_admin','admin']::app_role[]));

-- ---------- 4. QUEUE FUNCTIONS -----------------------------------------

create or replace function public.enqueue_notification(
  _user_id uuid,
  _channel text,
  _subject text,
  _body text,
  _link text default null,
  _template text default null,
  _payload jsonb default '{}'::jsonb,
  _priority smallint default 5,
  _scheduled_at timestamptz default now(),
  _related_table text default null,
  _related_id text default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare _id uuid;
begin
  insert into public.notification_queue
    (user_id, channel, subject, body, link, template, payload, priority,
     scheduled_at, related_table, related_id)
  values
    (_user_id, _channel, _subject, _body, _link, _template, coalesce(_payload,'{}'::jsonb),
     _priority, _scheduled_at, _related_table, _related_id)
  returning id into _id;
  return _id;
end $$;

-- Drain claimer: atomically lock up to N queued rows
create or replace function public.claim_pending_notifications(
  _limit int default 25,
  _worker text default 'cron'
) returns setof public.notification_queue
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  with cte as (
    select id from public.notification_queue
    where status = 'queued'
      and scheduled_at <= now()
      and attempts < max_attempts
    order by priority asc, scheduled_at asc
    limit _limit
    for update skip locked
  )
  update public.notification_queue q
     set status = 'sending',
         locked_at = now(),
         locked_by = _worker,
         attempts = attempts + 1
    from cte
   where q.id = cte.id
  returning q.*;
end $$;

create or replace function public.mark_notification_sent(
  _queue_id uuid,
  _provider text default null,
  _provider_message_id text default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare _row public.notification_queue;
begin
  update public.notification_queue
     set status = 'sent', sent_at = now(), locked_at = null, last_error = null
   where id = _queue_id
   returning * into _row;
  if _row.id is not null then
    insert into public.notification_deliveries
      (queue_id, user_id, channel, status, provider, provider_message_id)
    values
      (_row.id, _row.user_id, _row.channel, 'sent', _provider, _provider_message_id);
  end if;
end $$;

create or replace function public.mark_notification_failed(
  _queue_id uuid,
  _error text
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare _row public.notification_queue;
begin
  update public.notification_queue
     set status = case when attempts >= max_attempts then 'failed' else 'queued' end,
         locked_at = null,
         last_error = _error,
         scheduled_at = case
           when attempts >= max_attempts then scheduled_at
           else now() + (interval '1 minute' * power(2, attempts))   -- exp backoff
         end
   where id = _queue_id
   returning * into _row;
  if _row.id is not null then
    insert into public.notification_deliveries
      (queue_id, user_id, channel, status, detail)
    values
      (_row.id, _row.user_id, _row.channel, 'failed',
       jsonb_build_object('error', _error, 'attempt', _row.attempts));
  end if;
end $$;

-- ---------- 5. EXTEND notify_users (enqueue email channel too) ---------
create or replace function public.notify_users(
  _user_ids uuid[],
  _type text,
  _title text,
  _body text default null,
  _link text default null,
  _related_table text default null,
  _related_id text default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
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
        5, now(), _related_table, _related_id
      );
    end if;
  end loop;
end $$;

-- ---------- 6. WORKFLOW HELPERS ----------------------------------------
create or replace function public.start_workflow(
  _code text,
  _entity_type text,
  _entity_id text,
  _context jsonb default '{}'::jsonb
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare _def public.workflow_definitions;
        _inst_id uuid;
        _step jsonb;
        _idx int := 0;
begin
  select * into _def from public.workflow_definitions where code = _code and active;
  if _def.id is null then
    raise exception 'Workflow definition % not found or inactive', _code;
  end if;

  insert into public.workflow_instances
    (definition_id, entity_type, entity_id, initiated_by, context)
  values (_def.id, _entity_type, _entity_id, auth.uid(), coalesce(_context,'{}'::jsonb))
  returning id into _inst_id;

  for _step in select * from jsonb_array_elements(_def.steps) loop
    insert into public.workflow_steps
      (instance_id, step_index, role, due_at)
    values (
      _inst_id, _idx, _step->>'role',
      now() + make_interval(hours => coalesce((_step->>'sla_hours')::int, 24))
    );
    _idx := _idx + 1;
  end loop;
  return _inst_id;
end $$;

create or replace function public.advance_workflow(
  _instance_id uuid,
  _action text,         -- 'approve' or 'reject'
  _comment text default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare _inst public.workflow_instances;
        _step public.workflow_steps;
        _total int;
begin
  select * into _inst from public.workflow_instances where id = _instance_id for update;
  if _inst.id is null or _inst.status <> 'pending' then
    raise exception 'Workflow not pending';
  end if;

  select * into _step from public.workflow_steps
   where instance_id = _instance_id and step_index = _inst.current_step;

  if not public.has_role(auth.uid(), _step.role::app_role) then
    raise exception 'Forbidden: requires role %', _step.role;
  end if;

  update public.workflow_steps
     set decided_by = auth.uid(), decided_at = now(),
         action = _action, comment = _comment
   where id = _step.id;

  if _action = 'reject' then
    update public.workflow_instances
       set status = 'rejected', completed_at = now()
     where id = _instance_id;
    return;
  end if;

  select count(*) into _total from public.workflow_steps where instance_id = _instance_id;
  if _inst.current_step + 1 >= _total then
    update public.workflow_instances
       set status = 'approved', completed_at = now()
     where id = _instance_id;
  else
    update public.workflow_instances
       set current_step = current_step + 1
     where id = _instance_id;
  end if;
end $$;

create or replace function public.escalate_workflows()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare _n int;
begin
  with overdue as (
    update public.workflow_steps s
       set escalated = true
      from public.workflow_instances i
     where s.instance_id = i.id
       and i.status = 'pending'
       and s.step_index = i.current_step
       and s.decided_at is null
       and s.escalated = false
       and s.due_at < now()
    returning s.id, i.id as inst_id, s.role, i.entity_type, i.entity_id
  )
  select count(*) into _n from overdue;
  return _n;
end $$;
