-- OBSIDIAN NETWORK MODULE 5: IN-APP NOTIFICATIONS
-- Workspace event content is separated from each user's private inbox/read state.
-- Notification creation runs from the existing audit insert in the same transaction.

-- Platform Admin is a separate platform-level capability. There is deliberately no
-- client-facing grant/bootstrap path in this migration; trusted provisioning is a
-- database-owner operation until the dedicated Platform Admin module is delivered.
CREATE TABLE public.platform_admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE RESTRICT,
  granted_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  granted_by uuid REFERENCES auth.users (id) ON DELETE SET NULL
);
ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.platform_admins FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION private.is_platform_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.platform_admins AS pa WHERE pa.user_id = auth.uid()
  );
$function$;

CREATE OR REPLACE FUNCTION private.can_read_workspace(p_workspace_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT p_workspace_id IS NOT NULL
    AND (private.is_workspace_member(p_workspace_id) OR private.is_platform_admin());
$function$;

REVOKE ALL ON FUNCTION private.is_platform_admin() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_platform_admin() TO authenticated;
REVOKE ALL ON FUNCTION private.can_read_workspace(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.can_read_workspace(uuid) TO authenticated;

-- Read access for Platform Admin is explicit; mutation RPCs continue to check
-- private.current_workspace_role(...), so this does not grant write authority.
DROP POLICY IF EXISTS workspaces_select_for_members ON public.workspaces;
CREATE POLICY workspaces_select_for_members
ON public.workspaces
FOR SELECT
TO authenticated
USING ((SELECT private.can_read_workspace(id)));

DROP POLICY IF EXISTS workspace_members_select_for_members ON public.workspace_members;
CREATE POLICY workspace_members_select_for_members
ON public.workspace_members
FOR SELECT
TO authenticated
USING ((SELECT private.can_read_workspace(workspace_id)));

GRANT SELECT ON TABLE public.workspace_audit_logs TO authenticated;
CREATE POLICY workspace_audit_logs_select_for_platform_admin
ON public.workspace_audit_logs
FOR SELECT
TO authenticated
USING ((SELECT private.is_platform_admin()));

-- The member projection is a read-only Workspace query. Platform Admin can read
-- it without acquiring an Owner/Member/Viewer role.
CREATE OR REPLACE FUNCTION public.list_workspace_members(p_workspace_id uuid)
RETURNS TABLE (
  user_id uuid,
  display_name text,
  role text,
  joined_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT private.can_read_workspace(p_workspace_id) THEN
    RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT wm.user_id, p.display_name, wm.role, wm.joined_at
  FROM public.workspace_members AS wm
  LEFT JOIN public.profiles AS p ON p.id = wm.user_id
  WHERE wm.workspace_id = p_workspace_id
  ORDER BY
    CASE wm.role WHEN 'owner' THEN 0 WHEN 'member' THEN 1 ELSE 2 END,
    wm.joined_at,
    wm.user_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.list_workspace_invitations(p_workspace_id uuid)
RETURNS TABLE (
  invitation_id uuid,
  email_normalized text,
  role text,
  created_at timestamptz,
  expires_at timestamptz,
  status text,
  delivery_status text,
  sent_at timestamptz,
  last_delivery_error_code text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR (
    private.current_workspace_role(p_workspace_id) IS DISTINCT FROM 'owner'
    AND NOT private.is_platform_admin()
  ) THEN
    RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT wi.id, wi.email_normalized, wi.role, wi.created_at, wi.expires_at,
         CASE WHEN wi.status = 'pending' AND wi.expires_at <= pg_catalog.now() THEN 'expired' ELSE wi.status END,
         wi.delivery_status, wi.sent_at, wi.last_delivery_error_code
  FROM public.workspace_invitations AS wi
  WHERE wi.workspace_id = p_workspace_id
  ORDER BY wi.created_at DESC, wi.id;
END;
$function$;

-- One row is the event's Workspace-owned content. Recipients and read state live
-- in `notifications`, so Platform Admin does not inherit users' personal inbox state.
CREATE TABLE public.workspace_notification_events (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces (id) ON DELETE RESTRICT,
  audit_log_id uuid NOT NULL UNIQUE REFERENCES public.workspace_audit_logs (id) ON DELETE RESTRICT,
  actor_user_id uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  event_type text NOT NULL,
  category text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL,
  CONSTRAINT workspace_notification_events_type_values CHECK (event_type IN (
    'invitation_received', 'invitation_accepted', 'invitation_revoked',
    'member_removed', 'member_role_changed', 'owner_transferred',
    'workspace_updated', 'workspace_slug_changed', 'workspace_archived', 'workspace_restored'
  )),
  CONSTRAINT workspace_notification_events_category_values CHECK (category IN ('invitations', 'workspace', 'security')),
  CONSTRAINT workspace_notification_events_title_length CHECK (pg_catalog.char_length(title) BETWEEN 1 AND 120),
  CONSTRAINT workspace_notification_events_body_length CHECK (pg_catalog.char_length(body) BETWEEN 1 AND 500)
);
CREATE INDEX workspace_notification_events_workspace_created_idx
  ON public.workspace_notification_events (workspace_id, created_at DESC, id DESC);

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.workspace_notification_events (id) ON DELETE CASCADE,
  recipient_user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  read_at timestamptz,
  CONSTRAINT notifications_event_recipient_unique UNIQUE (event_id, recipient_user_id)
);
CREATE INDEX notifications_recipient_created_idx
  ON public.notifications (recipient_user_id, created_at DESC, id DESC);
CREATE INDEX notifications_recipient_unread_idx
  ON public.notifications (recipient_user_id, created_at DESC, id DESC)
  WHERE read_at IS NULL;

CREATE TABLE public.notification_preferences (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  invitation_updates_enabled boolean NOT NULL DEFAULT true,
  workspace_activity_enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

ALTER TABLE public.workspace_notification_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.workspace_notification_events FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE public.notifications FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE public.notification_preferences FROM PUBLIC, anon, authenticated, service_role;

-- Platform Admin can inspect all Workspace event content, but not another user's
-- inbox rows, read timestamps or notification preferences.
GRANT SELECT ON TABLE public.workspace_notification_events TO authenticated;
CREATE POLICY workspace_notification_events_select_for_platform_admin
ON public.workspace_notification_events
FOR SELECT TO authenticated
USING ((SELECT private.is_platform_admin()));

GRANT SELECT ON TABLE public.notifications TO authenticated;
CREATE POLICY notifications_select_own
ON public.notifications
FOR SELECT TO authenticated
USING (recipient_user_id = (SELECT auth.uid()));

GRANT SELECT ON TABLE public.notification_preferences TO authenticated;
GRANT INSERT (user_id, invitation_updates_enabled, workspace_activity_enabled)
ON TABLE public.notification_preferences TO authenticated;
GRANT UPDATE (user_id, invitation_updates_enabled, workspace_activity_enabled)
ON TABLE public.notification_preferences TO authenticated;
CREATE POLICY notification_preferences_select_own
ON public.notification_preferences
FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()));
CREATE POLICY notification_preferences_insert_own
ON public.notification_preferences
FOR INSERT TO authenticated
WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY notification_preferences_update_own
ON public.notification_preferences
FOR UPDATE TO authenticated
USING (user_id = (SELECT auth.uid()))
WITH CHECK (user_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION private.set_notification_preferences_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$function$;
CREATE TRIGGER notification_preferences_set_updated_at
BEFORE UPDATE ON public.notification_preferences
FOR EACH ROW EXECUTE FUNCTION private.set_notification_preferences_updated_at();
REVOKE ALL ON FUNCTION private.set_notification_preferences_updated_at() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION private.create_notification_preferences_for_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  INSERT INTO public.notification_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION private.create_notification_preferences_for_user() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER auth_user_create_notification_preferences
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION private.create_notification_preferences_for_user();

INSERT INTO public.notification_preferences (user_id)
SELECT u.id FROM auth.users AS u
ON CONFLICT (user_id) DO NOTHING;

-- Audit -> event -> recipient inbox rows is a single database transaction. The
-- audit id is the idempotency key; the trigger never trusts client-supplied content.
CREATE OR REPLACE FUNCTION private.create_workspace_notification_from_audit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_workspace_name text;
  v_event_type text;
  v_category text;
  v_title text;
  v_body text;
  v_event_id uuid;
BEGIN
  SELECT w.name INTO v_workspace_name
  FROM public.workspaces AS w
  WHERE w.id = NEW.workspace_id;
  IF NOT FOUND THEN RETURN NEW; END IF;

  CASE NEW.action
    WHEN 'member_invited' THEN
      v_event_type := 'invitation_received';
      v_category := 'invitations';
      v_title := 'Bạn được mời vào Workspace';
      v_body := 'Một lời mời tham gia Workspace “' || v_workspace_name || '” đã được gửi tới tài khoản của bạn.';
    WHEN 'invitation_revoked' THEN
      v_event_type := 'invitation_revoked';
      v_category := 'invitations';
      v_title := 'Lời mời Workspace đã bị thu hồi';
      v_body := 'Lời mời tham gia Workspace “' || v_workspace_name || '” không còn hiệu lực.';
    WHEN 'invitation_accepted' THEN
      v_event_type := 'invitation_accepted';
      v_category := 'invitations';
      v_title := 'Lời mời Workspace đã được chấp nhận';
      v_body := 'Một người được mời đã tham gia Workspace “' || v_workspace_name || '”.';
    WHEN 'member_removed' THEN
      v_event_type := 'member_removed';
      v_category := 'security';
      v_title := 'Bạn đã bị gỡ khỏi Workspace';
      v_body := 'Bạn không còn là thành viên của Workspace “' || v_workspace_name || '”.';
    WHEN 'member_role_changed' THEN
      v_event_type := 'member_role_changed';
      v_category := 'security';
      v_title := 'Vai trò Workspace của bạn đã thay đổi';
      v_body := 'Vai trò mới của bạn trong Workspace “' || v_workspace_name || '” là ' ||
        COALESCE(NEW.metadata ->> 'new_role', 'đã cập nhật') || '.';
    WHEN 'owner_transferred' THEN
      v_event_type := 'owner_transferred';
      v_category := 'security';
      v_title := 'Bạn đã được chuyển quyền Owner';
      v_body := 'Bạn hiện là Owner của Workspace “' || v_workspace_name || '”.';
    WHEN 'workspace_updated' THEN
      v_event_type := 'workspace_updated';
      v_category := 'workspace';
      v_title := 'Workspace đã được cập nhật';
      v_body := 'Thông tin Workspace “' || v_workspace_name || '” vừa thay đổi.';
    WHEN 'workspace_slug_changed' THEN
      v_event_type := 'workspace_slug_changed';
      v_category := 'workspace';
      v_title := 'Đường dẫn Workspace đã thay đổi';
      v_body := 'Đường dẫn truy cập Workspace “' || v_workspace_name || '” vừa được cập nhật.';
    WHEN 'workspace_archived' THEN
      v_event_type := 'workspace_archived';
      v_category := 'security';
      v_title := 'Workspace đã được lưu trữ';
      v_body := 'Workspace “' || v_workspace_name || '” đã được lưu trữ.';
    WHEN 'workspace_restored' THEN
      v_event_type := 'workspace_restored';
      v_category := 'security';
      v_title := 'Workspace đã được khôi phục';
      v_body := 'Workspace “' || v_workspace_name || '” đã được khôi phục.';
    ELSE
      RETURN NEW;
  END CASE;

  INSERT INTO public.workspace_notification_events (
    workspace_id, audit_log_id, actor_user_id, event_type, category, title, body, created_at
  ) VALUES (
    NEW.workspace_id, NEW.id, NEW.actor_user_id, v_event_type, v_category,
    v_title, v_body, NEW.created_at
  )
  ON CONFLICT (audit_log_id) DO NOTHING
  RETURNING id INTO v_event_id;
  IF v_event_id IS NULL THEN RETURN NEW; END IF;

  IF NEW.action IN ('member_invited', 'invitation_revoked') THEN
    INSERT INTO public.notifications (event_id, recipient_user_id, created_at)
    SELECT v_event_id, u.id, NEW.created_at
    FROM public.workspace_invitations AS wi
    JOIN auth.users AS u
      ON pg_catalog.lower(pg_catalog.btrim(u.email)) = wi.email_normalized
    LEFT JOIN public.notification_preferences AS np ON np.user_id = u.id
    WHERE wi.id = NEW.invitation_id
      AND u.id IS DISTINCT FROM NEW.actor_user_id
      AND COALESCE(np.invitation_updates_enabled, true)
    ON CONFLICT (event_id, recipient_user_id) DO NOTHING;
  ELSIF NEW.action = 'invitation_accepted' THEN
    INSERT INTO public.notifications (event_id, recipient_user_id, created_at)
    SELECT v_event_id, wi.created_by, NEW.created_at
    FROM public.workspace_invitations AS wi
    LEFT JOIN public.notification_preferences AS np ON np.user_id = wi.created_by
    WHERE wi.id = NEW.invitation_id
      AND wi.created_by IS NOT NULL
      AND wi.created_by IS DISTINCT FROM NEW.actor_user_id
      AND COALESCE(np.invitation_updates_enabled, true)
    ON CONFLICT (event_id, recipient_user_id) DO NOTHING;
  ELSIF NEW.action IN ('member_removed', 'member_role_changed', 'owner_transferred') THEN
    INSERT INTO public.notifications (event_id, recipient_user_id, created_at)
    VALUES (v_event_id, NEW.target_user_id, NEW.created_at)
    ON CONFLICT (event_id, recipient_user_id) DO NOTHING;
  ELSIF NEW.action IN ('workspace_updated', 'workspace_slug_changed') THEN
    INSERT INTO public.notifications (event_id, recipient_user_id, created_at)
    SELECT v_event_id, wm.user_id, NEW.created_at
    FROM public.workspace_members AS wm
    LEFT JOIN public.notification_preferences AS np ON np.user_id = wm.user_id
    WHERE wm.workspace_id = NEW.workspace_id
      AND wm.user_id IS DISTINCT FROM NEW.actor_user_id
      AND COALESCE(np.workspace_activity_enabled, true)
    ON CONFLICT (event_id, recipient_user_id) DO NOTHING;
  ELSIF NEW.action IN ('workspace_archived', 'workspace_restored') THEN
    -- Lifecycle/access changes are security-relevant and cannot be disabled.
    INSERT INTO public.notifications (event_id, recipient_user_id, created_at)
    SELECT v_event_id, wm.user_id, NEW.created_at
    FROM public.workspace_members AS wm
    WHERE wm.workspace_id = NEW.workspace_id
      AND wm.user_id IS DISTINCT FROM NEW.actor_user_id
    ON CONFLICT (event_id, recipient_user_id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION private.create_workspace_notification_from_audit() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER workspace_audit_create_notification
AFTER INSERT ON public.workspace_audit_logs
FOR EACH ROW EXECUTE FUNCTION private.create_workspace_notification_from_audit();

CREATE OR REPLACE FUNCTION public.list_my_notifications(
  p_limit integer DEFAULT 20,
  p_before_created_at timestamptz DEFAULT NULL,
  p_before_id uuid DEFAULT NULL,
  p_filter text DEFAULT 'all'
)
RETURNS TABLE (
  notification_id uuid,
  event_id uuid,
  workspace_id uuid,
  workspace_name text,
  event_type text,
  category text,
  title text,
  body text,
  actor_user_id uuid,
  created_at timestamptz,
  read_at timestamptz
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
  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50 THEN
    RAISE EXCEPTION 'Invalid page size' USING ERRCODE = '22023';
  END IF;
  IF (p_before_created_at IS NULL) <> (p_before_id IS NULL) THEN
    RAISE EXCEPTION 'Invalid notification cursor' USING ERRCODE = '22023';
  END IF;
  IF p_filter IS NULL OR p_filter NOT IN ('all', 'unread', 'read', 'invitations', 'workspace', 'security') THEN
    RAISE EXCEPTION 'Invalid notification filter' USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  SELECT n.id, e.id, e.workspace_id, w.name, e.event_type, e.category,
         e.title, e.body, e.actor_user_id, n.created_at, n.read_at
  FROM public.notifications AS n
  JOIN public.workspace_notification_events AS e ON e.id = n.event_id
  JOIN public.workspaces AS w ON w.id = e.workspace_id
  WHERE n.recipient_user_id = auth.uid()
    AND (p_before_created_at IS NULL OR (n.created_at, n.id) < (p_before_created_at, p_before_id))
    AND CASE p_filter
      WHEN 'unread' THEN n.read_at IS NULL
      WHEN 'read' THEN n.read_at IS NOT NULL
      WHEN 'invitations' THEN e.category = 'invitations'
      WHEN 'workspace' THEN e.category = 'workspace'
      WHEN 'security' THEN e.category = 'security'
      ELSE true
    END
  ORDER BY n.created_at DESC, n.id DESC
  LIMIT p_limit;
END;
$function$;

CREATE OR REPLACE FUNCTION public.count_my_unread_notifications()
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT pg_catalog.count(*)::integer
  FROM public.notifications AS n
  WHERE auth.uid() IS NOT NULL
    AND n.recipient_user_id = auth.uid()
    AND n.read_at IS NULL;
$function$;

CREATE OR REPLACE FUNCTION public.mark_notification_read(p_notification_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  UPDATE public.notifications AS n
  SET read_at = COALESCE(n.read_at, pg_catalog.now())
  WHERE n.id = p_notification_id AND n.recipient_user_id = auth.uid();
  RETURN FOUND;
END;
$function$;

CREATE OR REPLACE FUNCTION public.mark_all_notifications_read()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_updated integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  UPDATE public.notifications AS n
  SET read_at = pg_catalog.now()
  WHERE n.recipient_user_id = auth.uid() AND n.read_at IS NULL;
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated;
END;
$function$;

REVOKE ALL ON FUNCTION public.list_my_notifications(integer, timestamptz, uuid, text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.count_my_unread_notifications() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.mark_notification_read(uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.mark_all_notifications_read() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_my_notifications(integer, timestamptz, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.count_my_unread_notifications() TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_notification_read(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_all_notifications_read() TO authenticated;

-- Keep helper/trigger internals inaccessible as callable client RPCs.
REVOKE ALL ON FUNCTION private.set_notification_preferences_updated_at() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.create_notification_preferences_for_user() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.create_workspace_notification_from_audit() FROM PUBLIC, anon, authenticated, service_role;
