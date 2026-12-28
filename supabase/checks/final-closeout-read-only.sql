-- OBSIDIAN NETWORK: final Hosted review queries.
-- Every statement below is SELECT-only. No RPC/function is invoked and no data is changed.

-- 1. Hosted migration history (expected latest version: 20261228064651).
SELECT version, name
FROM supabase_migrations.schema_migrations
ORDER BY version;

-- 2. Public table RLS, policy count and effective app-role DML privileges.
SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS rls_forced,
  (SELECT pg_catalog.count(*)
   FROM pg_catalog.pg_policies p
   WHERE p.schemaname = 'public' AND p.tablename = c.relname) AS policy_count,
  pg_catalog.has_table_privilege('anon', c.oid, 'INSERT') AS anon_insert,
  pg_catalog.has_table_privilege('anon', c.oid, 'UPDATE') AS anon_update,
  pg_catalog.has_table_privilege('anon', c.oid, 'DELETE') AS anon_delete,
  pg_catalog.has_table_privilege('authenticated', c.oid, 'INSERT') AS authenticated_insert,
  pg_catalog.has_table_privilege('authenticated', c.oid, 'UPDATE') AS authenticated_update,
  pg_catalog.has_table_privilege('authenticated', c.oid, 'DELETE') AS authenticated_delete
FROM pg_catalog.pg_class c
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r'
ORDER BY c.relname;

-- 3. SECURITY DEFINER inventory, exact empty search_path config and effective EXECUTE.
SELECT
  pg_catalog.count(*) AS public_security_definer_total,
  pg_catalog.count(*) FILTER (
    WHERE EXISTS (
      SELECT 1
      FROM pg_catalog.unnest(COALESCE(p.proconfig, ARRAY[]::text[])) AS cfg(setting)
      WHERE cfg.setting = 'search_path=""'
    )
  ) AS empty_search_path_total,
  pg_catalog.count(*) FILTER (WHERE pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')) AS anon_executable,
  pg_catalog.count(*) FILTER (WHERE pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')) AS authenticated_executable,
  pg_catalog.count(*) FILTER (WHERE pg_catalog.has_function_privilege('service_role', p.oid, 'EXECUTE')) AS service_role_executable
FROM pg_catalog.pg_proc p
JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.prosecdef;

-- 4. List public SECURITY DEFINER functions callable by authenticated.
-- Review function bodies/callers; never bulk-revoke from this result alone.
SELECT
  p.oid::regprocedure::text AS signature,
  pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
  pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_exec,
  pg_catalog.has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_role_exec,
  COALESCE(p.proconfig::text, '{}') AS function_config
FROM pg_catalog.pg_proc p
JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.prosecdef
  AND pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
ORDER BY p.proname, p.oid::regprocedure::text;

-- 5. Policies for recipient-scoped and server-managed tables.
SELECT schemaname, tablename, policyname, roles, cmd, qual, with_check
FROM pg_catalog.pg_policies
WHERE schemaname = 'public'
  AND tablename IN (
    'system_notifications', 'system_notification_reads', 'notifications',
    'notification_preferences', 'workspace_invitations',
    'account_deletion_requests', 'workspace_members', 'workspaces'
  )
ORDER BY tablename, policyname;

-- 6. Data-state counts only. No user identifiers, email addresses, or token hashes.
SELECT 'account_deletion_requests' AS table_name, status AS state, pg_catalog.count(*) AS records
FROM public.account_deletion_requests
GROUP BY status
UNION ALL
SELECT 'workspace_invitations', status, pg_catalog.count(*)
FROM public.workspace_invitations
GROUP BY status
UNION ALL
SELECT 'system_notifications',
       CASE WHEN target_user_id IS NULL THEN 'broadcast' ELSE 'targeted' END,
       pg_catalog.count(*)
FROM public.system_notifications
GROUP BY 2
ORDER BY 1, 2;
