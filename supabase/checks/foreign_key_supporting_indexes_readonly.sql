-- Read-only verification for V4 foreign-key supporting indexes.
-- Run after the migration has been approved and applied to the intended project.
WITH expected(index_name, table_name, column_name) AS (VALUES
  ('platform_admin_access_logs_admin_user_id_idx', 'public.platform_admin_access_logs'::regclass, 'admin_user_id'),
  ('platform_admin_access_logs_workspace_id_idx', 'public.platform_admin_access_logs'::regclass, 'workspace_id'),
  ('platform_admin_action_logs_actor_admin_id_idx', 'public.platform_admin_action_logs'::regclass, 'actor_admin_id'),
  ('platform_admin_action_logs_target_user_id_idx', 'public.platform_admin_action_logs'::regclass, 'target_user_id'),
  ('platform_admins_granted_by_idx', 'public.platform_admins'::regclass, 'granted_by'),
  ('system_notification_reads_user_id_idx', 'public.system_notification_reads'::regclass, 'user_id'),
  ('system_notifications_created_by_idx', 'public.system_notifications'::regclass, 'created_by'),
  ('system_settings_updated_by_idx', 'public.system_settings'::regclass, 'updated_by'),
  ('workspace_audit_logs_actor_user_id_idx', 'public.workspace_audit_logs'::regclass, 'actor_user_id'),
  ('workspace_audit_logs_invitation_id_idx', 'public.workspace_audit_logs'::regclass, 'invitation_id'),
  ('workspace_audit_logs_target_user_id_idx', 'public.workspace_audit_logs'::regclass, 'target_user_id'),
  ('workspace_invitations_accepted_by_idx', 'public.workspace_invitations'::regclass, 'accepted_by'),
  ('workspace_invitations_created_by_idx', 'public.workspace_invitations'::regclass, 'created_by'),
  ('workspace_invitations_revoked_by_idx', 'public.workspace_invitations'::regclass, 'revoked_by'),
  ('workspace_notification_events_actor_user_id_idx', 'public.workspace_notification_events'::regclass, 'actor_user_id'),
  ('workspaces_archived_by_idx', 'public.workspaces'::regclass, 'archived_by'),
  ('workspaces_created_by_idx', 'public.workspaces'::regclass, 'created_by')
), actual AS (
  SELECT e.index_name, e.table_name, e.column_name,
         i.indisvalid, i.indisready, pg_get_indexdef(i.indexrelid) AS definition
  FROM expected e
  LEFT JOIN pg_class c ON c.oid = to_regclass(format('public.%I', e.index_name))::oid
  LEFT JOIN pg_index i ON i.indexrelid = c.oid AND i.indrelid = e.table_name::oid
)
SELECT index_name, table_name::text AS table_name, column_name,
       COALESCE(indisvalid AND indisready AND definition LIKE '% USING btree (' || column_name || ')%', false) AS verified,
       definition
FROM actual
ORDER BY index_name;
