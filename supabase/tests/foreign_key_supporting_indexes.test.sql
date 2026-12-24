-- Supabase Local pgTAP regression test for V4 supporting indexes.
-- Read-only assertions. Transaction is rolled back at the end.
BEGIN;
SELECT no_plan();

SELECT ok(
  EXISTS (SELECT 1 FROM pg_index i WHERE i.indexrelid = to_regclass('public.platform_admin_access_logs_admin_user_id_idx') AND i.indrelid = 'public.platform_admin_access_logs'::regclass AND i.indisvalid AND i.indisready AND pg_get_indexdef(i.indexrelid) LIKE '% USING btree (admin_user_id)'),
  'platform_admin_access_logs.admin_user_id has a valid B-tree supporting index'
);
SELECT ok(
  EXISTS (SELECT 1 FROM pg_index i WHERE i.indexrelid = to_regclass('public.platform_admin_access_logs_workspace_id_idx') AND i.indrelid = 'public.platform_admin_access_logs'::regclass AND i.indisvalid AND i.indisready AND pg_get_indexdef(i.indexrelid) LIKE '% USING btree (workspace_id)'),
  'platform_admin_access_logs.workspace_id has a valid B-tree supporting index'
);
SELECT ok(
  EXISTS (SELECT 1 FROM pg_index i WHERE i.indexrelid = to_regclass('public.platform_admin_action_logs_actor_admin_id_idx') AND i.indrelid = 'public.platform_admin_action_logs'::regclass AND i.indisvalid AND i.indisready AND pg_get_indexdef(i.indexrelid) LIKE '% USING btree (actor_admin_id)'),
  'platform_admin_action_logs.actor_admin_id has a valid B-tree supporting index'
);
SELECT ok(
  EXISTS (SELECT 1 FROM pg_index i WHERE i.indexrelid = to_regclass('public.platform_admin_action_logs_target_user_id_idx') AND i.indrelid = 'public.platform_admin_action_logs'::regclass AND i.indisvalid AND i.indisready AND pg_get_indexdef(i.indexrelid) LIKE '% USING btree (target_user_id)'),
  'platform_admin_action_logs.target_user_id has a valid B-tree supporting index'
);
SELECT ok(
  EXISTS (SELECT 1 FROM pg_index i WHERE i.indexrelid = to_regclass('public.platform_admins_granted_by_idx') AND i.indrelid = 'public.platform_admins'::regclass AND i.indisvalid AND i.indisready AND pg_get_indexdef(i.indexrelid) LIKE '% USING btree (granted_by)'),
  'platform_admins.granted_by has a valid B-tree supporting index'
);
SELECT ok(
  EXISTS (SELECT 1 FROM pg_index i WHERE i.indexrelid = to_regclass('public.system_notification_reads_user_id_idx') AND i.indrelid = 'public.system_notification_reads'::regclass AND i.indisvalid AND i.indisready AND pg_get_indexdef(i.indexrelid) LIKE '% USING btree (user_id)'),
  'system_notification_reads.user_id has a valid B-tree supporting index'
);
SELECT ok(
  EXISTS (SELECT 1 FROM pg_index i WHERE i.indexrelid = to_regclass('public.system_notifications_created_by_idx') AND i.indrelid = 'public.system_notifications'::regclass AND i.indisvalid AND i.indisready AND pg_get_indexdef(i.indexrelid) LIKE '% USING btree (created_by)'),
  'system_notifications.created_by has a valid B-tree supporting index'
);
SELECT ok(
  EXISTS (SELECT 1 FROM pg_index i WHERE i.indexrelid = to_regclass('public.system_settings_updated_by_idx') AND i.indrelid = 'public.system_settings'::regclass AND i.indisvalid AND i.indisready AND pg_get_indexdef(i.indexrelid) LIKE '% USING btree (updated_by)'),
  'system_settings.updated_by has a valid B-tree supporting index'
);
SELECT ok(
  EXISTS (SELECT 1 FROM pg_index i WHERE i.indexrelid = to_regclass('public.workspace_audit_logs_actor_user_id_idx') AND i.indrelid = 'public.workspace_audit_logs'::regclass AND i.indisvalid AND i.indisready AND pg_get_indexdef(i.indexrelid) LIKE '% USING btree (actor_user_id)'),
  'workspace_audit_logs.actor_user_id has a valid B-tree supporting index'
);
SELECT ok(
  EXISTS (SELECT 1 FROM pg_index i WHERE i.indexrelid = to_regclass('public.workspace_audit_logs_invitation_id_idx') AND i.indrelid = 'public.workspace_audit_logs'::regclass AND i.indisvalid AND i.indisready AND pg_get_indexdef(i.indexrelid) LIKE '% USING btree (invitation_id)'),
  'workspace_audit_logs.invitation_id has a valid B-tree supporting index'
);
SELECT ok(
  EXISTS (SELECT 1 FROM pg_index i WHERE i.indexrelid = to_regclass('public.workspace_audit_logs_target_user_id_idx') AND i.indrelid = 'public.workspace_audit_logs'::regclass AND i.indisvalid AND i.indisready AND pg_get_indexdef(i.indexrelid) LIKE '% USING btree (target_user_id)'),
  'workspace_audit_logs.target_user_id has a valid B-tree supporting index'
);
SELECT ok(
  EXISTS (SELECT 1 FROM pg_index i WHERE i.indexrelid = to_regclass('public.workspace_invitations_accepted_by_idx') AND i.indrelid = 'public.workspace_invitations'::regclass AND i.indisvalid AND i.indisready AND pg_get_indexdef(i.indexrelid) LIKE '% USING btree (accepted_by)'),
  'workspace_invitations.accepted_by has a valid B-tree supporting index'
);
SELECT ok(
  EXISTS (SELECT 1 FROM pg_index i WHERE i.indexrelid = to_regclass('public.workspace_invitations_created_by_idx') AND i.indrelid = 'public.workspace_invitations'::regclass AND i.indisvalid AND i.indisready AND pg_get_indexdef(i.indexrelid) LIKE '% USING btree (created_by)'),
  'workspace_invitations.created_by has a valid B-tree supporting index'
);
SELECT ok(
  EXISTS (SELECT 1 FROM pg_index i WHERE i.indexrelid = to_regclass('public.workspace_invitations_revoked_by_idx') AND i.indrelid = 'public.workspace_invitations'::regclass AND i.indisvalid AND i.indisready AND pg_get_indexdef(i.indexrelid) LIKE '% USING btree (revoked_by)'),
  'workspace_invitations.revoked_by has a valid B-tree supporting index'
);
SELECT ok(
  EXISTS (SELECT 1 FROM pg_index i WHERE i.indexrelid = to_regclass('public.workspace_notification_events_actor_user_id_idx') AND i.indrelid = 'public.workspace_notification_events'::regclass AND i.indisvalid AND i.indisready AND pg_get_indexdef(i.indexrelid) LIKE '% USING btree (actor_user_id)'),
  'workspace_notification_events.actor_user_id has a valid B-tree supporting index'
);
SELECT ok(
  EXISTS (SELECT 1 FROM pg_index i WHERE i.indexrelid = to_regclass('public.workspaces_archived_by_idx') AND i.indrelid = 'public.workspaces'::regclass AND i.indisvalid AND i.indisready AND pg_get_indexdef(i.indexrelid) LIKE '% USING btree (archived_by)'),
  'workspaces.archived_by has a valid B-tree supporting index'
);
SELECT ok(
  EXISTS (SELECT 1 FROM pg_index i WHERE i.indexrelid = to_regclass('public.workspaces_created_by_idx') AND i.indrelid = 'public.workspaces'::regclass AND i.indisvalid AND i.indisready AND pg_get_indexdef(i.indexrelid) LIKE '% USING btree (created_by)'),
  'workspaces.created_by has a valid B-tree supporting index'
);

SELECT * FROM finish();
ROLLBACK;
