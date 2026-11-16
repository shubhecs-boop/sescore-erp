
DROP POLICY IF EXISTS q_read_all ON public.tender_queries;
DROP POLICY IF EXISTS milestones_r ON public.tender_milestones;
DROP POLICY IF EXISTS prebid_r ON public.tender_pre_bid_meetings;
DROP POLICY IF EXISTS scrape_jobs_r ON public.tender_scrape_jobs;

CREATE POLICY tender_milestones_scoped_read ON public.tender_milestones
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.tenders t
    WHERE t.id = tender_milestones.tender_id
      AND t.company_id = public.current_company_id()
  )
);

CREATE POLICY tender_pre_bid_scoped_read ON public.tender_pre_bid_meetings
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.tenders t
    WHERE t.id = tender_pre_bid_meetings.tender_id
      AND t.company_id = public.current_company_id()
  )
);

CREATE POLICY tender_scrape_jobs_scoped_read ON public.tender_scrape_jobs
FOR SELECT TO authenticated
USING (
  public.has_any_role(auth.uid(),
    ARRAY['super_admin','admin','tender_manager']::public.app_role[])
);
