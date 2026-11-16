CREATE TABLE public.procurement_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type text NOT NULL CHECK (entity_type IN ('po','grn')),
  entity_id uuid NOT NULL,
  step_no integer NOT NULL,
  step_name text NOT NULL,
  action text NOT NULL CHECK (action IN ('signed','approved','rejected','pending')),
  signature_status text NOT NULL DEFAULT 'signed' CHECK (signature_status IN ('pending','signed','rejected')),
  actor_id uuid,
  actor_name text,
  actor_role text,
  comment text,
  signed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_proc_appr_entity ON public.procurement_approvals(entity_type, entity_id, step_no);

ALTER TABLE public.procurement_approvals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "pa_read_all" ON public.procurement_approvals
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "pa_priv_insert" ON public.procurement_approvals
  FOR INSERT TO authenticated
  WITH CHECK (
    has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'accounts'::app_role,'purchase_manager'::app_role,'store_keeper'::app_role])
  );