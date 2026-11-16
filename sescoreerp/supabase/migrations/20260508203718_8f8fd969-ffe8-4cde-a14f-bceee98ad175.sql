-- Extend payroll_status enum
ALTER TYPE payroll_status ADD VALUE IF NOT EXISTS 'pending_approval' BEFORE 'approved';
ALTER TYPE payroll_status ADD VALUE IF NOT EXISTS 'rejected';

-- Maker-checker columns
ALTER TABLE public.payroll_runs
  ADD COLUMN IF NOT EXISTS submitted_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS approval_comment text,
  ADD COLUMN IF NOT EXISTS rejected_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS rejected_at timestamptz,
  ADD COLUMN IF NOT EXISTS rejection_reason text;

-- Audit trail table
CREATE TABLE IF NOT EXISTS public.payroll_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payroll_run_id uuid NOT NULL REFERENCES public.payroll_runs(id) ON DELETE CASCADE,
  action text NOT NULL CHECK (action IN ('submitted','approved','rejected','marked_paid','reopened','comment')),
  actor_id uuid NOT NULL REFERENCES auth.users(id),
  actor_name text,
  actor_role text,
  comment text,
  snapshot_totals jsonb,
  previous_status text,
  new_status text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payroll_approvals_run ON public.payroll_approvals(payroll_run_id, created_at DESC);

ALTER TABLE public.payroll_approvals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "appr_priv_read" ON public.payroll_approvals
  FOR SELECT TO authenticated
  USING (
    is_admin(auth.uid())
    OR has_role(auth.uid(), 'hr'::app_role)
    OR has_role(auth.uid(), 'accounts'::app_role)
    OR EXISTS (
      SELECT 1 FROM public.payslips p
      JOIN public.employees e ON e.id = p.employee_id
      WHERE p.payroll_run_id = payroll_approvals.payroll_run_id
        AND e.user_id = auth.uid()
    )
  );

CREATE POLICY "appr_priv_insert" ON public.payroll_approvals
  FOR INSERT TO authenticated
  WITH CHECK (
    actor_id = auth.uid()
    AND (
      is_admin(auth.uid())
      OR has_role(auth.uid(), 'hr'::app_role)
      OR has_role(auth.uid(), 'accounts'::app_role)
    )
  );