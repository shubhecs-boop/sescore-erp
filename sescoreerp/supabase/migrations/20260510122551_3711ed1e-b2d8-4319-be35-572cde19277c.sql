
-- ============================================================
-- Phase 1: Enterprise hardening foundation
-- ============================================================

-- ----- activity_log -----
CREATE TABLE IF NOT EXISTS public.activity_log (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id     uuid,
  actor_role   text,
  action       text NOT NULL,
  entity_type  text,
  entity_id    text,
  before_data  jsonb,
  after_data   jsonb,
  ip           text,
  user_agent   text,
  request_id   text,
  details      jsonb,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_activity_log_entity ON public.activity_log(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_activity_log_actor ON public.activity_log(actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_log_action ON public.activity_log(action, created_at DESC);
ALTER TABLE public.activity_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "activity_log admin read" ON public.activity_log;
CREATE POLICY "activity_log admin read" ON public.activity_log
  FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "activity_log own read" ON public.activity_log;
CREATE POLICY "activity_log own read" ON public.activity_log
  FOR SELECT TO authenticated
  USING (actor_id = auth.uid());

-- No INSERT/UPDATE/DELETE policies => only SECURITY DEFINER fns/triggers can write.

-- ----- login_attempts -----
CREATE TABLE IF NOT EXISTS public.login_attempts (
  id          bigserial PRIMARY KEY,
  email       text,
  ip          text,
  user_agent  text,
  success     boolean NOT NULL,
  reason      text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_login_attempts_email ON public.login_attempts(email, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_login_attempts_ip ON public.login_attempts(ip, created_at DESC);
ALTER TABLE public.login_attempts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "login_attempts admin read" ON public.login_attempts;
CREATE POLICY "login_attempts admin read" ON public.login_attempts
  FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));
-- writes are SECURITY DEFINER fn only

-- ----- user_sessions -----
CREATE TABLE IF NOT EXISTS public.user_sessions (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL,
  jwt_id         text,
  ip             text,
  user_agent     text,
  started_at     timestamptz NOT NULL DEFAULT now(),
  last_seen_at   timestamptz NOT NULL DEFAULT now(),
  ended_at       timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_user_sessions_jwt ON public.user_sessions(jwt_id) WHERE jwt_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON public.user_sessions(user_id, last_seen_at DESC);
ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "user_sessions own read" ON public.user_sessions;
CREATE POLICY "user_sessions own read" ON public.user_sessions
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin(auth.uid()));

-- ----- user_devices -----
CREATE TABLE IF NOT EXISTS public.user_devices (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid NOT NULL,
  device_fingerprint  text NOT NULL,
  label               text,
  last_seen_at        timestamptz NOT NULL DEFAULT now(),
  trusted             boolean NOT NULL DEFAULT false,
  created_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, device_fingerprint)
);
ALTER TABLE public.user_devices ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "user_devices own all" ON public.user_devices;
CREATE POLICY "user_devices own all" ON public.user_devices
  FOR ALL TO authenticated
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()))
  WITH CHECK (user_id = auth.uid() OR public.is_admin(auth.uid()));

-- ----- rate_limits -----
CREATE TABLE IF NOT EXISTS public.rate_limits (
  bucket              text NOT NULL,
  key                 text NOT NULL,
  count               int  NOT NULL DEFAULT 0,
  window_started_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (bucket, key)
);
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;
-- no policies — server-only access via SECURITY DEFINER fns

-- ----- rl_check fn (ad-hoc throttle helper) -----
CREATE OR REPLACE FUNCTION public.rl_check(_bucket text, _key text, _max int, _window_seconds int)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  cur_count int;
  win_start timestamptz;
BEGIN
  INSERT INTO public.rate_limits(bucket, key, count, window_started_at)
  VALUES (_bucket, _key, 1, now())
  ON CONFLICT (bucket, key) DO UPDATE
    SET count = CASE
                  WHEN public.rate_limits.window_started_at < now() - make_interval(secs => _window_seconds)
                    THEN 1
                  ELSE public.rate_limits.count + 1
                END,
        window_started_at = CASE
                  WHEN public.rate_limits.window_started_at < now() - make_interval(secs => _window_seconds)
                    THEN now()
                  ELSE public.rate_limits.window_started_at
                END
  RETURNING count, window_started_at INTO cur_count, win_start;
  RETURN cur_count <= _max;
END;
$$;

-- ----- assert_action helper -----
-- Mirrors src/lib/rbac-matrix.ts ACTION_ROLES; super_admin/admin always allowed.
CREATE OR REPLACE FUNCTION public.action_roles(_action text)
RETURNS public.app_role[]
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE _action
    -- Procurement
    WHEN 'indent.create'   THEN ARRAY['super_admin','admin','purchase_manager','store_keeper','site_engineer','project_manager']::public.app_role[]
    WHEN 'indent.approve'  THEN ARRAY['super_admin','admin','purchase_manager']::public.app_role[]
    WHEN 'rfq.create'      THEN ARRAY['super_admin','admin','purchase_manager']::public.app_role[]
    WHEN 'po.create'       THEN ARRAY['super_admin','admin','purchase_manager','accounts']::public.app_role[]
    WHEN 'po.approve'      THEN ARRAY['super_admin','admin','accounts']::public.app_role[]
    WHEN 'grn.create'      THEN ARRAY['super_admin','admin','store_keeper','purchase_manager']::public.app_role[]
    WHEN 'variance.decide' THEN ARRAY['super_admin','admin','accounts']::public.app_role[]
    -- HR
    WHEN 'payroll.run'     THEN ARRAY['super_admin','admin','hr','accounts']::public.app_role[]
    WHEN 'payroll.approve' THEN ARRAY['super_admin','admin','accounts']::public.app_role[]
    WHEN 'payroll.export'  THEN ARRAY['super_admin','admin','accounts']::public.app_role[]
    WHEN 'form16.generate' THEN ARRAY['super_admin','admin','hr','accounts']::public.app_role[]
    WHEN 'employee.write'  THEN ARRAY['super_admin','admin','hr']::public.app_role[]
    WHEN 'leave.approve'   THEN ARRAY['super_admin','admin','hr','project_manager']::public.app_role[]
    -- Tenders
    WHEN 'tender.write'         THEN ARRAY['super_admin','admin','tender_manager']::public.app_role[]
    WHEN 'tender.portals.write' THEN ARRAY['super_admin','admin','tender_manager']::public.app_role[]
    -- CRM / Vendors / Inventory / Projects
    WHEN 'vendor.write'    THEN ARRAY['super_admin','admin','purchase_manager','accounts']::public.app_role[]
    WHEN 'client.write'    THEN ARRAY['super_admin','admin','tender_manager','project_manager']::public.app_role[]
    WHEN 'lead.convert'    THEN ARRAY['super_admin','admin','tender_manager']::public.app_role[]
    WHEN 'stock.transfer'  THEN ARRAY['super_admin','admin','store_keeper','purchase_manager']::public.app_role[]
    WHEN 'warehouse.write' THEN ARRAY['super_admin','admin','store_keeper','purchase_manager']::public.app_role[]
    WHEN 'item.write'      THEN ARRAY['super_admin','admin','store_keeper','purchase_manager']::public.app_role[]
    WHEN 'project.write'   THEN ARRAY['super_admin','admin','project_manager']::public.app_role[]
    WHEN 'dms.write'       THEN ARRAY['super_admin','admin','hr','accounts','project_manager','tender_manager']::public.app_role[]
    -- HSE & Quality
    WHEN 'hse.write'       THEN ARRAY['super_admin','admin','project_manager','site_engineer','hr']::public.app_role[]
    WHEN 'ptw.issue'       THEN ARRAY['super_admin','admin','project_manager','site_engineer']::public.app_role[]
    WHEN 'qa.template.write'   THEN ARRAY['super_admin','admin','project_manager']::public.app_role[]
    WHEN 'qa.inspection.write' THEN ARRAY['super_admin','admin','project_manager','site_engineer']::public.app_role[]
    WHEN 'ncr.write'           THEN ARRAY['super_admin','admin','project_manager','site_engineer']::public.app_role[]
    -- CRM approvals
    WHEN 'quote.submit'     THEN ARRAY['super_admin','admin','tender_manager']::public.app_role[]
    WHEN 'quote.review'     THEN ARRAY['super_admin','admin','tender_manager']::public.app_role[]
    WHEN 'quote.approve'    THEN ARRAY['super_admin','admin']::public.app_role[]
    WHEN 'contract.submit'  THEN ARRAY['super_admin','admin','tender_manager']::public.app_role[]
    WHEN 'contract.review'  THEN ARRAY['super_admin','admin']::public.app_role[]
    WHEN 'contract.approve' THEN ARRAY['super_admin','admin']::public.app_role[]
    WHEN 'contract.sign'    THEN ARRAY['super_admin','admin']::public.app_role[]
    -- Admin
    WHEN 'user.manage'      THEN ARRAY['super_admin','admin']::public.app_role[]
    ELSE ARRAY['super_admin','admin']::public.app_role[]
  END
$$;

CREATE OR REPLACE FUNCTION public.assert_action(_action text)
RETURNS void
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _allowed public.app_role[];
  _override boolean;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;
  -- explicit override (deny wins)
  SELECT bool_or(allowed) INTO _override
    FROM public.role_permission_overrides o
    JOIN public.user_roles ur ON ur.role = o.role
   WHERE ur.user_id = auth.uid() AND o.action = _action;
  IF _override IS NOT NULL THEN
    IF _override THEN RETURN; ELSE
      RAISE EXCEPTION 'Forbidden: action % denied by override', _action USING ERRCODE = '42501';
    END IF;
  END IF;
  _allowed := public.action_roles(_action);
  IF NOT public.has_any_role(auth.uid(), _allowed) THEN
    RAISE EXCEPTION 'Forbidden: action % requires one of %', _action, _allowed
      USING ERRCODE = '42501';
  END IF;
END;
$$;

-- ----- is_login_throttled -----
CREATE OR REPLACE FUNCTION public.is_login_throttled(_email text, _ip text)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM (
      SELECT count(*) AS c
      FROM public.login_attempts
      WHERE success = false
        AND created_at > now() - interval '15 minutes'
        AND (email = _email OR ip = _ip)
    ) s
    WHERE s.c > 10
  );
$$;

-- ----- record_login_attempt -----
CREATE OR REPLACE FUNCTION public.record_login_attempt(_email text, _ip text, _ua text, _success boolean, _reason text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  INSERT INTO public.login_attempts(email, ip, user_agent, success, reason)
  VALUES (_email, _ip, _ua, _success, _reason);
$$;

-- ----- log_app_action: server-side audit insert -----
CREATE OR REPLACE FUNCTION public.log_app_action(
  _action text,
  _entity_type text,
  _entity_id text,
  _details jsonb,
  _ip text,
  _ua text
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE _role text;
BEGIN
  SELECT role::text INTO _role FROM public.user_roles WHERE user_id = auth.uid() LIMIT 1;
  INSERT INTO public.activity_log(actor_id, actor_role, action, entity_type, entity_id, details, ip, user_agent)
  VALUES (auth.uid(), _role, _action, _entity_type, _entity_id, _details, _ip, _ua);
END;
$$;

-- ----- generic table-mutation audit trigger -----
CREATE OR REPLACE FUNCTION public.tg_activity_log()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _role text;
  _id text;
  _before jsonb;
  _after jsonb;
BEGIN
  SELECT role::text INTO _role FROM public.user_roles WHERE user_id = auth.uid() LIMIT 1;

  IF TG_OP = 'INSERT' THEN
    _id := COALESCE((to_jsonb(NEW)->>'id'), NULL);
    _after := to_jsonb(NEW);
  ELSIF TG_OP = 'UPDATE' THEN
    _id := COALESCE((to_jsonb(NEW)->>'id'), NULL);
    _before := to_jsonb(OLD);
    _after := to_jsonb(NEW);
  ELSE
    _id := COALESCE((to_jsonb(OLD)->>'id'), NULL);
    _before := to_jsonb(OLD);
  END IF;

  INSERT INTO public.activity_log(actor_id, actor_role, action, entity_type, entity_id, before_data, after_data)
  VALUES (auth.uid(), _role, lower(TG_OP), TG_TABLE_NAME, _id, _before, _after);

  RETURN COALESCE(NEW, OLD);
END;
$$;

-- attach to sensitive tables (drop+create idempotently)
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'quotations','contracts','gst_invoices','vendor_invoices','purchase_orders','grns',
    'payroll_runs','employees','user_roles','role_permission_overrides',
    'leave_requests','ra_bills','sc_ra_bills','projects'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_activity_log ON public.%I', t);
    EXECUTE format(
      'CREATE TRIGGER trg_activity_log AFTER INSERT OR UPDATE OR DELETE ON public.%I
         FOR EACH ROW EXECUTE FUNCTION public.tg_activity_log()', t);
  END LOOP;
END $$;
