
-- 1) profiles: scope HR reads to same company
DROP POLICY IF EXISTS profiles_self_read ON public.profiles;
CREATE POLICY profiles_self_read ON public.profiles
FOR SELECT TO authenticated
USING (
  auth.uid() = id
  OR public.has_role(auth.uid(), 'super_admin')
  OR public.has_role(auth.uid(), 'admin')
  OR (
    public.has_role(auth.uid(), 'hr')
    AND company_id = public.current_company_id()
  )
  OR company_id = public.current_company_id()
);

-- 2) project_milestones: scope reads by parent project company
DROP POLICY IF EXISTS milestones_r ON public.project_milestones;
CREATE POLICY milestones_r ON public.project_milestones
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.projects p
    WHERE p.id = project_milestones.project_id
      AND p.company_id = public.current_company_id()
  )
);

-- 3) tender_oem_compliance: drop the permissive USING (true) policy
DROP POLICY IF EXISTS oem_read_all ON public.tender_oem_compliance;
