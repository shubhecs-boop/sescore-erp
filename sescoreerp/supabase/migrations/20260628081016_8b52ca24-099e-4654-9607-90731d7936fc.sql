-- Fix cross-tenant data exposure on cost_centres, tender_milestones, tender_pre_bid_meetings
DROP POLICY IF EXISTS cc_read_auth ON public.cost_centres;
CREATE POLICY cc_read_scoped ON public.cost_centres
  FOR SELECT TO authenticated
  USING (public.is_global_viewer() OR company_id = public.current_company_id());

DROP POLICY IF EXISTS tmil_read_all ON public.tender_milestones;
DROP POLICY IF EXISTS pbm_r ON public.tender_pre_bid_meetings;
