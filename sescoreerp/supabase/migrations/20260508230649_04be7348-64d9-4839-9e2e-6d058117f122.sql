-- Seed workflow + step for vendor invoice variance approvals
INSERT INTO public.approval_workflows (name, entity_type, is_active)
VALUES ('Vendor invoice variance', 'vendor_invoice_variance', true)
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.approval_steps (workflow_id, step_no, approver_role, is_optional)
SELECT w.id, 1, 'accounts'::public.app_role, false
FROM public.approval_workflows w
WHERE w.entity_type = 'vendor_invoice_variance'
  AND NOT EXISTS (
    SELECT 1 FROM public.approval_steps s WHERE s.workflow_id = w.id AND s.step_no = 1
  );

-- Faster lookups by entity
CREATE INDEX IF NOT EXISTS idx_areq_entity
  ON public.approval_requests (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_aact_request
  ON public.approval_actions (request_id, acted_at DESC);