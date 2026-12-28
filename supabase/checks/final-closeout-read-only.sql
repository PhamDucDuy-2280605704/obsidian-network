-- OBSIDIAN NETWORK: final Hosted review queries.
-- Every statement below is SELECT-only; no RPC/function is invoked and no data is changed.

-- 1. Hosted migration history (expected latest version: 20261228064651).
SELECT version, name
FROM supabase_migrations.schema_migrations
ORDER BY version;

-- 2. Public table RLS and browser DML grants.
SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS rls_forced,
  (SELECT count(*) FROM pg_catalog.pg_policies p
   WHERE p.schemaname = 'public' AND p.tablename = c.relname) AS policy_count,
  has_table_privilege('anon', c.oid, 'INSERT') AS anon_insert,
  has_table_privilege('anon', c.oid, 'UPDATE') AS anon_update,
  has_table_privilege('anon', c.oid, 'DELETE') AS anon_delete,
  has_table_privilege('authenticated', c.oid, 'INSERT') AS authenticated_insert,
  has_table_privilege('authenticated', c.oid, 'UPDATE') AS authenticated_update,
  has_table_privilege('authenticated', c.oid, 'DELETE') AS authenticated_delete
FROM pg_catalog.pg_class c
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r'
ORDER BY c.relname;

-- 3. Public SECURITY DEFINER inventory and effective EXECUTE.
SELECT
  count(*) AS public_security_definer_total,
  count(*) FILTER (WHERE EXISTS (
    SELECT 1 FROM unnest(coalesce(p.proconfig, ARRAY[]::text[])) AS cfg(setting)
    WHERE cfg.setting = 'search_path=""'
  )) AS empty_search_path_total,
  count(*) FILTER (WHERE has_function_privilege('anon', p.oid, 'EXECUTE')) AS anon_executable,
  count(*) FILTER (WHERE has_function_privilege('authenticated', p.oid, 'EXECUTE')) AS authenticated_executable,
  count(*) FILTER (WHERE has_function_privilege('service_role', p.oid, 'EXECUTE')) AS service_role_executable
FROM pg_catalog.pg_proc p
JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.prosecdef;

-- 4. Public SECURITY DEFINER functions callable by authenticated: review each caller/body; never bulk-revoke.
SELECT
  p.oid::regprocedure::text AS signature,
  has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_exec,
  has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_role_exec,
  coalesce(p.proconfig::text, '{}') AS function_config,
  pg_get_functiondef(p.oid) AS definition
FROM pg_catalog.pg_proc p
JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.prosecdef
  AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
ORDER BY p.proname, p.oid::regprocedure::text;

-- 5. Recipient-scoped and server-managed table policies.
SELECT schemaname, tablename, policyname, roles, cmd, qual, with_check
FROM pg_catalog.pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('system_notifications','system_notification_reads','notifications',
    'notification_preferences','workspace_invitations','account_deletion_requests',
    'workspace_members','workspaces')
ORDER BY tablename, policyname;

-- 6. Counts only; no user identifiers, emails or token hashes.
SELECT 'account_deletion_requests' AS table_name, status AS state, count(*) AS records
FROM public.account_deletion_requests GROUP BY status
UNION ALL
SELECT 'workspace_invitations', status, count(*) FROM public.workspace_invitations GROUP BY status
UNION ALL
SELECT 'system_notifications', CASE WHEN target_user_id IS NULL THEN 'broadcast' ELSE 'targeted' END,
       count(*) FROM public.system_notifications GROUP BY 2
ORDER BY 1, 2;
