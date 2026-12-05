DROP POLICY IF EXISTS "Anyone can insert visits" ON public.page_visits;
DROP POLICY IF EXISTS "Anyone can view visits" ON public.page_visits;
REVOKE ALL ON public.page_visits FROM anon, authenticated;
GRANT ALL ON public.page_visits TO service_role;
DELETE FROM public.page_visits WHERE id IS NOT NULL;