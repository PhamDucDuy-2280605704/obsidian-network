-- OBSIDIAN NETWORK V4: supporting indexes for foreign-key columns.
-- Derived from the Supabase Performance Advisor snapshot (2026-12-24).
-- No table data is changed. This migration only adds B-tree indexes.

CREATE INDEX IF NOT EXISTS platform_admin_access_logs_admin_user_id_idx
  ON public.platform_admin_access_logs (admin_user_id);
CREATE INDEX IF NOT EXISTS platform_admin_access_logs_workspace_id_idx
  ON public.platform_admin_access_logs (workspace_id);
CREATE INDEX IF NOT EXISTS platform_admin_action_logs_actor_admin_id_idx
  ON public.platform_admin_action_logs (actor_admin_id);
CREATE INDEX IF NOT EXISTS platform_admin_action_logs_target_user_id_idx
  ON public.platform_admin_action_logs (target_user_id);
CREATE INDEX IF NOT EXISTS platform_admins_granted_by_idx
  ON public.platform_admins (granted_by);
CREATE INDEX IF NOT EXISTS system_notification_reads_user_id_idx
  ON public.system_notification_reads (user_id);
CREATE INDEX IF NOT EXISTS system_notifications_created_by_idx
  ON public.system_notifications (created_by);
CREATE INDEX IF NOT EXISTS system_settings_updated_by_idx
  ON public.system_settings (updated_by);
CREATE INDEX IF NOT EXISTS workspace_audit_logs_actor_user_id_idx
  ON public.workspace_audit_logs (actor_user_id);
CREATE INDEX IF NOT EXISTS workspace_audit_logs_invitation_id_idx
  ON public.workspace_audit_logs (invitation_id);
CREATE INDEX IF NOT EXISTS workspace_audit_logs_target_user_id_idx
  ON public.workspace_audit_logs (target_user_id);
CREATE INDEX IF NOT EXISTS workspace_invitations_accepted_by_idx
  ON public.workspace_invitations (accepted_by);
CREATE INDEX IF NOT EXISTS workspace_invitations_created_by_idx
  ON public.workspace_invitations (created_by);
CREATE INDEX IF NOT EXISTS workspace_invitations_revoked_by_idx
  ON public.workspace_invitations (revoked_by);
CREATE INDEX IF NOT EXISTS workspace_notification_events_actor_user_id_idx
  ON public.workspace_notification_events (actor_user_id);
CREATE INDEX IF NOT EXISTS workspaces_archived_by_idx
  ON public.workspaces (archived_by);
CREATE INDEX IF NOT EXISTS workspaces_created_by_idx
  ON public.workspaces (created_by);
