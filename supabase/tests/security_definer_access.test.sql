-- OBSIDIAN NETWORK: SECURITY DEFINER and server-only access regression tests.
-- Run only against Supabase Local test data. This test does not mutate production.
BEGIN;
SELECT no_plan();

-- Every SECURITY DEFINER routine in the exposed public schema must pin an empty search_path.
SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_proc AS p
    JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef
      AND NOT COALESCE(p.proconfig, ARRAY[]::text[]) @> ARRAY['search_path=""']
  ),
  'Every public SECURITY DEFINER function pins an empty search_path'
);

-- PUBLIC/anon must not be able to invoke any public SECURITY DEFINER routine.
SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_proc AS p
    JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef
      AND pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
  ),
  'No public SECURITY DEFINER function is executable by anon or inherited PUBLIC grants'
);

SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_proc AS p
    JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef
      AND pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
      AND pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid), 'auth.uid()') = 0
      AND pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid), 'private.require_platform_admin()') = 0
      AND pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid), 'private.is_platform_admin()') = 0
      AND pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid), 'private.current_workspace_role') = 0
  ),
  'Every authenticated SECURITY DEFINER RPC contains a signed-in actor or trusted scope guard'
);

-- System notification mutations and invitation delivery bookkeeping are server-only RPCs.
SELECT ok(
  NOT pg_catalog.has_function_privilege('anon', 'public.admin_create_system_notification(uuid,text,text,uuid)'::regprocedure, 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('authenticated', 'public.admin_create_system_notification(uuid,text,text,uuid)'::regprocedure, 'EXECUTE')
  AND pg_catalog.has_function_privilege('service_role', 'public.admin_create_system_notification(uuid,text,text,uuid)'::regprocedure, 'EXECUTE'),
  'System notification creation is executable only by service_role'
);
SELECT ok(
  NOT pg_catalog.has_function_privilege('anon', 'public.admin_delete_system_notification(uuid,uuid)'::regprocedure, 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('authenticated', 'public.admin_delete_system_notification(uuid,uuid)'::regprocedure, 'EXECUTE')
  AND pg_catalog.has_function_privilege('service_role', 'public.admin_delete_system_notification(uuid,uuid)'::regprocedure, 'EXECUTE'),
  'System notification deletion is executable only by service_role'
);
SELECT ok(
  NOT pg_catalog.has_function_privilege('anon', 'public.record_workspace_invitation_delivery(uuid,text,text)'::regprocedure, 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('authenticated', 'public.record_workspace_invitation_delivery(uuid,text,text)'::regprocedure, 'EXECUTE')
  AND pg_catalog.has_function_privilege('service_role', 'public.record_workspace_invitation_delivery(uuid,text,text)'::regprocedure, 'EXECUTE'),
  'Invitation delivery bookkeeping is executable only by service_role'
);
SELECT ok(
  NOT pg_catalog.has_function_privilege('anon', 'public.complete_account_deletion_request(uuid)'::regprocedure, 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('authenticated', 'public.complete_account_deletion_request(uuid)'::regprocedure, 'EXECUTE')
  AND pg_catalog.has_function_privilege('service_role', 'public.complete_account_deletion_request(uuid)'::regprocedure, 'EXECUTE'),
  'Account deletion finalization is executable only by service_role'
);

-- Admin query and platform operations must re-check trusted Platform Admin membership in SQL.
SELECT ok(
  pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.admin_list_access_logs(integer,integer)'::regprocedure), 'private.require_platform_admin()') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.admin_list_audit_logs(uuid,integer,integer)'::regprocedure), 'private.require_platform_admin()') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.admin_list_workspace_invitations(uuid)'::regprocedure), 'private.require_platform_admin()') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.admin_list_workspaces(text,text,integer,integer)'::regprocedure), 'private.require_platform_admin()') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.admin_platform_overview()'::regprocedure), 'private.require_platform_admin()') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.admin_open_workspace(uuid)'::regprocedure), 'private.require_platform_admin()') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.admin_management_overview()'::regprocedure), 'private.is_platform_admin()') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.admin_archive_workspace(uuid)'::regprocedure), 'private.is_platform_admin()') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.admin_restore_workspace(uuid)'::regprocedure), 'private.is_platform_admin()') > 0,
  'Admin RPCs enforce Platform Admin membership inside the database'
);

-- Workspace mutation RPCs must derive the actor from auth.uid() and enforce Owner role.
SELECT ok(
  pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.update_workspace_details(uuid,text,text)'::regprocedure), 'private.current_workspace_role') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.change_workspace_slug(uuid,text)'::regprocedure), 'private.current_workspace_role') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.change_workspace_member_role(uuid,uuid,text)'::regprocedure), 'private.current_workspace_role') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.remove_workspace_member(uuid,uuid)'::regprocedure), 'private.current_workspace_role') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.transfer_workspace_owner(uuid,uuid)'::regprocedure), 'private.current_workspace_role') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.archive_workspace(uuid)'::regprocedure), 'private.current_workspace_role') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.restore_workspace(uuid)'::regprocedure), 'private.current_workspace_role') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.create_workspace_invitation(uuid,text,text,text)'::regprocedure), 'private.current_workspace_role') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.resend_workspace_invitation(uuid,uuid,text)'::regprocedure), 'private.current_workspace_role') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.revoke_workspace_invitation(uuid,uuid)'::regprocedure), 'private.current_workspace_role') > 0,
  'Workspace mutation RPCs re-check current Owner membership in the database'
);

SELECT ok(
  pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.create_workspace(text,text,text)'::regprocedure), 'auth.uid()') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.create_workspace(text,text,text)'::regprocedure), 'email_confirmed_at') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.accept_workspace_invitation(text)'::regprocedure), 'auth.uid()') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.accept_workspace_invitation(text)'::regprocedure), 'email_confirmed_at') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.accept_workspace_invitation(text)'::regprocedure), 'email_normalized') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.accept_workspace_invitation(text)'::regprocedure), 'expires_at') > 0,
  'Workspace creation and invitation acceptance validate the signed-in, verified account'
);

-- Personal inbox RPCs must bind every read/write to the currently authenticated recipient.
SELECT ok(
  pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.list_my_notifications(integer,timestamp with time zone,uuid,text)'::regprocedure), 'recipient_user_id') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.list_my_notifications(integer,timestamp with time zone,uuid,text)'::regprocedure), 'auth.uid()') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.count_my_unread_notifications()'::regprocedure), 'recipient_user_id') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.count_my_unread_notifications()'::regprocedure), 'auth.uid()') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.mark_notification_read(uuid)'::regprocedure), 'recipient_user_id') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.mark_notification_read(uuid)'::regprocedure), 'auth.uid()') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.mark_all_notifications_read()'::regprocedure), 'recipient_user_id') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.mark_all_notifications_read()'::regprocedure), 'auth.uid()') > 0,
  'Workspace notification inbox RPCs are scoped to auth.uid()'
);
SELECT ok(
  pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.list_my_system_notifications(integer)'::regprocedure), 'target_user_id') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.list_my_system_notifications(integer)'::regprocedure), 'auth.uid()') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.count_my_unread_system_notifications()'::regprocedure), 'target_user_id') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.count_my_unread_system_notifications()'::regprocedure), 'auth.uid()') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.mark_my_system_notification_read(uuid)'::regprocedure), 'target_user_id') > 0
  AND pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.mark_my_system_notification_read(uuid)'::regprocedure), 'auth.uid()') > 0,
  'System notification read-state RPCs are scoped to the current recipient'
);

-- SYSTEM_NOTIFICATION_TABLE_ACL_REGRESSION_V1: browser roles can read only through recipient-scoped RLS; all writes stay server-side.
SELECT ok(
  pg_catalog.has_table_privilege('authenticated', 'public.system_notifications', 'SELECT')
  AND pg_catalog.has_table_privilege('authenticated', 'public.system_notification_reads', 'SELECT')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'public.system_notifications', 'INSERT')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'public.system_notifications', 'UPDATE')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'public.system_notifications', 'DELETE')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'public.system_notification_reads', 'INSERT')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'public.system_notification_reads', 'UPDATE')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'public.system_notification_reads', 'DELETE')
  AND NOT pg_catalog.has_table_privilege('anon', 'public.system_notifications', 'SELECT')
  AND NOT pg_catalog.has_table_privilege('anon', 'public.system_notification_reads', 'SELECT')
  AND NOT pg_catalog.has_table_privilege('anon', 'public.system_notifications', 'INSERT')
  AND NOT pg_catalog.has_table_privilege('anon', 'public.system_notifications', 'UPDATE')
  AND NOT pg_catalog.has_table_privilege('anon', 'public.system_notifications', 'DELETE')
  AND NOT pg_catalog.has_table_privilege('anon', 'public.system_notification_reads', 'INSERT')
  AND NOT pg_catalog.has_table_privilege('anon', 'public.system_notification_reads', 'UPDATE')
  AND NOT pg_catalog.has_table_privilege('anon', 'public.system_notification_reads', 'DELETE')
  AND pg_catalog.has_table_privilege('service_role', 'public.system_notifications', 'SELECT')
  AND pg_catalog.has_table_privilege('service_role', 'public.system_notifications', 'INSERT')
  AND pg_catalog.has_table_privilege('service_role', 'public.system_notifications', 'UPDATE')
  AND pg_catalog.has_table_privilege('service_role', 'public.system_notifications', 'DELETE')
  AND pg_catalog.has_table_privilege('service_role', 'public.system_notification_reads', 'SELECT')
  AND pg_catalog.has_table_privilege('service_role', 'public.system_notification_reads', 'INSERT')
  AND pg_catalog.has_table_privilege('service_role', 'public.system_notification_reads', 'UPDATE')
  AND pg_catalog.has_table_privilege('service_role', 'public.system_notification_reads', 'DELETE'),
  'System notification tables are recipient-readable by authenticated and writable only by service_role'
);

SELECT ok(
  (SELECT pg_catalog.count(*) = 2
   FROM pg_catalog.pg_class AS c
   JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public'
     AND c.relname IN ('system_notifications', 'system_notification_reads')
     AND c.relrowsecurity)
  AND EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies
    WHERE schemaname = 'public' AND tablename = 'system_notifications'
      AND policyname = 'system_notifications_read_recipient' AND cmd = 'SELECT'
  )
  AND EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies
    WHERE schemaname = 'public' AND tablename = 'system_notification_reads'
      AND policyname = 'system_notification_reads_select_own' AND cmd = 'SELECT'
  )
  AND NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies
    WHERE schemaname = 'public' AND tablename = 'system_notification_reads'
      AND cmd IN ('INSERT', 'UPDATE', 'DELETE', 'ALL')
  ),
  'System notification tables keep RLS and expose only recipient-scoped SELECT policies to browser roles'
);

-- These tables are intentionally server-managed. RLS is enabled and browser roles have no direct ACL.
SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM (VALUES
      ('account_deletion_confirmations'),
      ('platform_admin_access_logs'),
      ('platform_admin_action_logs'),
      ('platform_admins'),
      ('system_settings'),
      ('workspace_invitations')
    ) AS t(table_name)
    WHERE NOT EXISTS (
      SELECT 1
      FROM pg_catalog.pg_class AS c
      JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname = t.table_name
        AND c.relrowsecurity
    )
  ),
  'All server-managed admin/deletion/invitation tables have RLS enabled'
);
SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM (VALUES
      ('account_deletion_confirmations'),
      ('platform_admin_access_logs'),
      ('platform_admin_action_logs'),
      ('platform_admins'),
      ('system_settings'),
      ('workspace_invitations')
    ) AS t(table_name)
    CROSS JOIN (VALUES ('anon'), ('authenticated')) AS r(role_name)
    CROSS JOIN (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE')) AS a(privilege_name)
    WHERE pg_catalog.has_table_privilege(r.role_name, 'public.' || t.table_name, a.privilege_name)
  ),
  'Browser roles have no direct table privileges on server-managed tables'
);

SELECT ok(
  NOT pg_catalog.has_table_privilege('authenticated', 'public.platform_admins', 'INSERT')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'public.platform_admins', 'UPDATE')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'public.platform_admins', 'DELETE'),
  'Authenticated users cannot grant or revoke Platform Admin directly'
);

SELECT * FROM finish();
ROLLBACK;
