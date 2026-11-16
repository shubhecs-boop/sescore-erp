DROP POLICY IF EXISTS "wf_template_steps_select" ON public.tender_workflow_template_steps;
CREATE POLICY "wf_template_steps_select" ON public.tender_workflow_template_steps
FOR SELECT TO authenticated
USING (
  template_id IN (
    SELECT t.id FROM public.tender_workflow_templates t
    WHERE public.has_role(auth.uid(), 'super_admin'::app_role)
       OR t.company_id IN (SELECT p.company_id FROM public.profiles p WHERE p.id = auth.uid())
  )
);