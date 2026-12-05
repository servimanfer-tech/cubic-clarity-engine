-- The app no longer records visits and the public /analytics page is gone.
-- Stop anyone from reading or writing the old visit log with the public key.
DROP POLICY IF EXISTS "Anyone can view visits" ON public.page_visits;
DROP POLICY IF EXISTS "Anyone can insert visits" ON public.page_visits;
