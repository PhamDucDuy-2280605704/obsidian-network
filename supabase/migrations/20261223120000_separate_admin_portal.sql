-- OBSIDIAN NETWORK: dedicated Admin Portal data plane.
-- Admin access is always validated by current_user_is_platform_admin() using the
-- dedicated Admin session. Service-role writes are restricted to server actions.

CREATE TABLE IF NOT EXISTS public.system_settings (
  key text PRIMARY KEY CHECK (key ~ '^[a-z][a-z0-9_.-]{1,63}$'),
  value jsonb NOT NULL,
  updated_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.system_settings FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.system_settings TO service_role;

CREATE TABLE IF NOT EXISTS public.system_notifications (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  title text NOT NULL CHECK (pg_catalog.char_length(pg_catalog.btrim(title)) BETWEEN 1 AND 120),
  content text NOT NULL CHECK (pg_catalog.char_length(pg_catalog.btrim(content)) BETWEEN 1 AND 1000),
  target_user_id uuid REFERENCES auth.users (id) ON DELETE CASCADE,
  is_system boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);
CREATE INDEX IF NOT EXISTS system_notifications_created_idx
  ON public.system_notifications (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS system_notifications_target_idx
  ON public.system_notifications (target_user_id, created_at DESC);
ALTER TABLE public.system_notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.system_notifications FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.system_notifications TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.system_notifications TO service_role;
CREATE POLICY system_notifications_read_recipient
ON public.system_notifications
FOR SELECT TO authenticated
USING (
  (target_user_id IS NULL)
  OR target_user_id = (SELECT auth.uid())
);

CREATE TABLE IF NOT EXISTS public.system_notification_reads (
  notification_id uuid NOT NULL REFERENCES public.system_notifications (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  read_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  PRIMARY KEY (notification_id, user_id)
);
ALTER TABLE public.system_notification_reads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.system_notification_reads FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.system_notification_reads TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.system_notification_reads TO service_role;
CREATE POLICY system_notification_reads_select_own
ON public.system_notification_reads
FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()));
CREATE POLICY system_notification_reads_insert_own
ON public.system_notification_reads
FOR INSERT TO authenticated
WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY system_notification_reads_update_own
ON public.system_notification_reads
FOR UPDATE TO authenticated
USING (user_id = (SELECT auth.uid()))
WITH CHECK (user_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.list_my_system_notifications(p_limit integer DEFAULT 20)
RETURNS TABLE (
  id uuid,
  title text,
  content text,
  is_system boolean,
  created_at timestamptz,
  is_read boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT n.id, n.title, n.content, n.is_system, n.created_at,
         (r.read_at IS NOT NULL) AS is_read
  FROM public.system_notifications AS n
  LEFT JOIN public.system_notification_reads AS r
    ON r.notification_id = n.id AND r.user_id = auth.uid()
  WHERE n.target_user_id IS NULL OR n.target_user_id = auth.uid()
  ORDER BY n.created_at DESC, n.id DESC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 20), 1), 100);
END;
$function$;

CREATE OR REPLACE FUNCTION public.count_my_unread_system_notifications()
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT pg_catalog.count(*)
  FROM public.system_notifications AS n
  WHERE auth.uid() IS NOT NULL
    AND (n.target_user_id IS NULL OR n.target_user_id = auth.uid())
    AND NOT EXISTS (
      SELECT 1 FROM public.system_notification_reads AS r
      WHERE r.notification_id = n.id AND r.user_id = auth.uid()
    );
$function$;

CREATE OR REPLACE FUNCTION public.mark_my_system_notification_read(p_notification_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.system_notification_reads (notification_id, user_id, read_at)
  SELECT n.id, auth.uid(), pg_catalog.now()
  FROM public.system_notifications AS n
  WHERE n.id = p_notification_id
    AND (n.target_user_id IS NULL OR n.target_user_id = auth.uid())
  ON CONFLICT (notification_id, user_id)
  DO UPDATE SET read_at = EXCLUDED.read_at;

  RETURN FOUND;
END;
$function$;

REVOKE ALL ON FUNCTION public.list_my_system_notifications(integer) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.count_my_unread_system_notifications() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.mark_my_system_notification_read(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_my_system_notifications(integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.count_my_unread_system_notifications() TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_my_system_notification_read(uuid) TO authenticated;

CREATE TABLE IF NOT EXISTS public.platform_admin_action_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_admin_id uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  action text NOT NULL CHECK (pg_catalog.char_length(action) BETWEEN 1 AND 80),
  target_user_id uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);
CREATE INDEX IF NOT EXISTS platform_admin_action_logs_created_idx
  ON public.platform_admin_action_logs (created_at DESC, id DESC);
ALTER TABLE public.platform_admin_action_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.platform_admin_action_logs FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.platform_admin_action_logs TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.platform_admin_action_logs_id_seq TO service_role;

-- Provisioning and role management stays server-side. Preserve the database
-- trigger that prevents removing the final Platform Admin.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.platform_admins TO service_role;
GRANT SELECT ON TABLE public.platform_admin_access_logs TO service_role;


CREATE OR REPLACE FUNCTION public.admin_management_overview()
RETURNS TABLE (
  users_total bigint,
  system_notifications_total bigint,
  admin_actions_total bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_platform_admin() THEN
    RAISE EXCEPTION 'Platform Admin access required' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    (SELECT pg_catalog.count(*) FROM auth.users AS u WHERE NOT EXISTS (SELECT 1 FROM public.platform_admins AS pa WHERE pa.user_id = u.id)),
    (SELECT pg_catalog.count(*) FROM public.system_notifications),
    (SELECT pg_catalog.count(*) FROM public.platform_admin_action_logs);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_management_overview() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_management_overview() TO authenticated;


CREATE OR REPLACE FUNCTION public.admin_archive_workspace(p_workspace_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_status text;
  v_invitation record;
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_platform_admin() THEN
    RAISE EXCEPTION 'Platform Admin access required' USING ERRCODE = '42501';
  END IF;
  SELECT w.status INTO v_status
  FROM public.workspaces AS w
  WHERE w.id = p_workspace_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workspace not found' USING ERRCODE = 'P0002'; END IF;
  IF v_status <> 'active' THEN RAISE EXCEPTION 'Workspace is not active' USING ERRCODE = '55000'; END IF;

  -- Match the normal Owner archive flow: pending invitations become revoked
  -- and each revocation is audited before the Workspace archive event.
  FOR v_invitation IN
    UPDATE public.workspace_invitations
    SET status = 'revoked', revoked_at = pg_catalog.now(), revoked_by = auth.uid()
    WHERE workspace_id = p_workspace_id AND status = 'pending'
    RETURNING id
  LOOP
    INSERT INTO public.workspace_audit_logs (
      workspace_id, actor_user_id, action, invitation_id, metadata
    ) VALUES (p_workspace_id, auth.uid(), 'invitation_revoked', v_invitation.id, '{}'::jsonb);
  END LOOP;

  UPDATE public.workspaces
  SET status = 'archived', archived_at = pg_catalog.now(), archived_by = auth.uid()
  WHERE id = p_workspace_id;

  INSERT INTO public.workspace_audit_logs (workspace_id, actor_user_id, action, metadata)
  VALUES (p_workspace_id, auth.uid(), 'workspace_archived', '{}'::jsonb);
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_restore_workspace(p_workspace_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_status text;
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_platform_admin() THEN
    RAISE EXCEPTION 'Platform Admin access required' USING ERRCODE = '42501';
  END IF;
  SELECT w.status INTO v_status
  FROM public.workspaces AS w
  WHERE w.id = p_workspace_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workspace not found' USING ERRCODE = 'P0002'; END IF;
  IF v_status <> 'archived' THEN RAISE EXCEPTION 'Workspace is not archived' USING ERRCODE = '55000'; END IF;

  UPDATE public.workspaces
  SET status = 'active', archived_at = NULL, archived_by = NULL
  WHERE id = p_workspace_id;

  INSERT INTO public.workspace_audit_logs (workspace_id, actor_user_id, action, metadata)
  VALUES (p_workspace_id, auth.uid(), 'workspace_restored', '{}'::jsonb);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_archive_workspace(uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_restore_workspace(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_archive_workspace(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_restore_workspace(uuid) TO authenticated;
