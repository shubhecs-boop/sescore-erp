CREATE OR REPLACE FUNCTION public.due_tender_portals()
RETURNS SETOF public.tender_portals
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public
AS $$
  SELECT * FROM public.tender_portals
  WHERE is_active = true
    AND (next_scrape_at IS NULL OR next_scrape_at <= now())
  ORDER BY next_scrape_at NULLS FIRST
$$;
REVOKE EXECUTE ON FUNCTION public.due_tender_portals() FROM PUBLIC, anon, authenticated;