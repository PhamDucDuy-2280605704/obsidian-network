-- Allow the server-only Platform Admin service-role client to read profile names.
-- This does not grant access to anon/authenticated and does not change RLS policies.
GRANT SELECT ON TABLE public.profiles TO service_role;