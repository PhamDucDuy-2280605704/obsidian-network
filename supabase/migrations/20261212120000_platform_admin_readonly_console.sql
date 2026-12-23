-- OBSIDIAN NETWORK MODULE 6: PLATFORM ADMIN (READ-ONLY CONSOLE)
--
-- Quyền của Platform Admin (theo quyết định của chủ dự án): CHỈ ĐỌC nội dung Workspace trên toàn nền tảng.
-- Migration này KHÔNG cấp bất kỳ quyền ghi nào, KHÔNG mở thêm quyền đọc notification inbox/preferences/profile
-- của người khác, và KHÔNG có đường cấp Platform Admin từ phía client: việc cấp quyền là thao tác của chủ database
-- (xem docs/PLATFORM-ADMIN.md). Mọi hàm bên dưới tự kiểm tra Platform Admin ở phía database.

-- 1) Không để mất Platform Admin cuối cùng (kể cả khi thao tác trực tiếp trong SQL Editor).
CREATE OR REPLACE FUNCTION private.prevent_last_platform_admin_removal()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  -- Khóa mọi dòng để hai thao tác xóa đồng thời không cùng thấy "còn 2 admin".
  PERFORM 1 FROM public.platform_admins FOR UPDATE;

  IF TG_OP = 'TRUNCATE' THEN
    RAISE EXCEPTION 'Cannot remove every Platform Admin' USING ERRCODE = '23514';
  END IF;

  IF (SELECT pg_catalog.count(*) FROM public.platform_admins) <= 1 THEN
    RAISE EXCEPTION 'Cannot remove the last Platform Admin' USING ERRCODE = '23514';
  END IF;

  RETURN OLD;
END;
$function$;

REVOKE ALL ON FUNCTION private.prevent_last_platform_admin_removal() FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS platform_admins_keep_last_row ON public.platform_admins;
CREATE TRIGGER platform_admins_keep_last_row
BEFORE DELETE ON public.platform_admins
FOR EACH ROW EXECUTE FUNCTION private.prevent_last_platform_admin_removal();

DROP TRIGGER IF EXISTS platform_admins_keep_any_row ON public.platform_admins;
CREATE TRIGGER platform_admins_keep_any_row
BEFORE TRUNCATE ON public.platform_admins
FOR EACH STATEMENT EXECUTE FUNCTION private.prevent_last_platform_admin_removal();

-- 2) Nhật ký truy cập của Platform Admin (ai đã mở Workspace nào, lúc nào). Không có chính sách RLS nào:
--    chỉ các hàm SECURITY DEFINER bên dưới ghi và đọc được.
CREATE TABLE public.platform_admin_access_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admin_user_id uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  workspace_id uuid REFERENCES public.workspaces (id) ON DELETE SET NULL,
  action text NOT NULL CHECK (action IN ('view_workspace')),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);
ALTER TABLE public.platform_admin_access_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.platform_admin_access_logs FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON SEQUENCE public.platform_admin_access_logs_id_seq FROM PUBLIC, anon, authenticated, service_role;
CREATE INDEX platform_admin_access_logs_created_at_idx ON public.platform_admin_access_logs (created_at DESC, id DESC);

-- 3) Hàm kiểm tra dùng chung (private) và hàm công khai cho giao diện biết có hiển thị khu quản trị hay không.
CREATE OR REPLACE FUNCTION private.require_platform_admin()
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF NOT private.is_platform_admin() THEN
    RAISE EXCEPTION 'Platform Admin access denied' USING ERRCODE = '42501';
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION private.require_platform_admin() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.require_platform_admin() TO authenticated;

-- Che email lời mời: giữ ký tự đầu và tên miền, phần còn lại bị che.
CREATE OR REPLACE FUNCTION private.mask_email(p_email text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $function$
  SELECT CASE
    WHEN p_email IS NULL OR pg_catalog.strpos(p_email, '@') < 2 THEN NULL
    ELSE pg_catalog.left(p_email, 1) || '***' || pg_catalog.substr(p_email, pg_catalog.strpos(p_email, '@'))
  END;
$function$;

REVOKE ALL ON FUNCTION private.mask_email(text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.mask_email(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.current_user_is_platform_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT private.is_platform_admin();
$function$;

-- 4) Tổng quan nền tảng: chỉ số đếm, không có dữ liệu cá nhân.
CREATE OR REPLACE FUNCTION public.admin_platform_overview()
RETURNS TABLE (
  workspaces_total bigint,
  workspaces_active bigint,
  workspaces_archived bigint,
  memberships_total bigint,
  pending_invitations bigint,
  audit_events_7d bigint,
  platform_admins bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  PERFORM private.require_platform_admin();

  RETURN QUERY
  SELECT
    (SELECT pg_catalog.count(*) FROM public.workspaces),
    (SELECT pg_catalog.count(*) FROM public.workspaces AS w WHERE w.status = 'active'),
    (SELECT pg_catalog.count(*) FROM public.workspaces AS w WHERE w.status = 'archived'),
    (SELECT pg_catalog.count(*) FROM public.workspace_members),
    (SELECT pg_catalog.count(*) FROM public.workspace_invitations AS i
       WHERE i.status = 'pending' AND i.expires_at > pg_catalog.now()),
    (SELECT pg_catalog.count(*) FROM public.workspace_audit_logs AS l
       WHERE l.created_at >= pg_catalog.now() - interval '7 days'),
    (SELECT pg_catalog.count(*) FROM public.platform_admins);
END;
$function$;

-- 5) Danh sách Workspace toàn nền tảng (siêu dữ liệu, không có email hay thông tin cá nhân).
CREATE OR REPLACE FUNCTION public.admin_list_workspaces(
  p_search text DEFAULT NULL,
  p_status text DEFAULT NULL,
  p_limit integer DEFAULT 25,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  name text,
  slug text,
  status text,
  created_at timestamptz,
  member_count bigint,
  total_count bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_limit integer := least(greatest(coalesce(p_limit, 25), 1), 100);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_search text := nullif(pg_catalog.btrim(p_search), '');
  v_pattern text;
BEGIN
  PERFORM private.require_platform_admin();

  IF p_status IS NOT NULL AND p_status NOT IN ('active', 'archived') THEN
    RAISE EXCEPTION 'Invalid status filter' USING ERRCODE = '22023';
  END IF;

  IF v_search IS NOT NULL THEN
    v_pattern := '%' || pg_catalog.replace(pg_catalog.replace(pg_catalog.replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  END IF;

  RETURN QUERY
  SELECT
    w.id, w.name, w.slug, w.status, w.created_at,
    (SELECT pg_catalog.count(*) FROM public.workspace_members AS m WHERE m.workspace_id = w.id),
    pg_catalog.count(*) OVER ()
  FROM public.workspaces AS w
  WHERE (p_status IS NULL OR w.status = p_status)
    AND (v_pattern IS NULL OR w.name ILIKE v_pattern ESCAPE '\' OR w.slug ILIKE v_pattern ESCAPE '\')
  ORDER BY w.created_at DESC, w.id
  LIMIT v_limit OFFSET v_offset;
END;
$function$;

-- 6) Mở một Workspace ở chế độ chỉ đọc và ghi nhật ký truy cập trong cùng một lệnh.
CREATE OR REPLACE FUNCTION public.admin_open_workspace(p_workspace_id uuid)
RETURNS TABLE (
  id uuid,
  name text,
  slug text,
  description text,
  status text,
  created_at timestamptz,
  archived_at timestamptz,
  member_count bigint
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  PERFORM private.require_platform_admin();

  IF p_workspace_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.workspaces AS w WHERE w.id = p_workspace_id
  ) THEN
    RETURN;
  END IF;

  INSERT INTO public.platform_admin_access_logs (admin_user_id, workspace_id, action)
  VALUES (auth.uid(), p_workspace_id, 'view_workspace');

  RETURN QUERY
  SELECT
    w.id, w.name, w.slug, w.description, w.status, w.created_at, w.archived_at,
    (SELECT pg_catalog.count(*) FROM public.workspace_members AS m WHERE m.workspace_id = w.id)
  FROM public.workspaces AS w
  WHERE w.id = p_workspace_id;
END;
$function$;

-- 7) Lời mời của một Workspace ở dạng đã che email (không có token hash).
CREATE OR REPLACE FUNCTION public.admin_list_workspace_invitations(p_workspace_id uuid)
RETURNS TABLE (
  invitation_id uuid,
  masked_email text,
  role text,
  status text,
  created_at timestamptz,
  expires_at timestamptz,
  delivery_status text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  PERFORM private.require_platform_admin();

  RETURN QUERY
  SELECT i.id, private.mask_email(i.email_normalized), i.role, i.status, i.created_at, i.expires_at, i.delivery_status
  FROM public.workspace_invitations AS i
  WHERE i.workspace_id = p_workspace_id
  ORDER BY i.created_at DESC, i.id
  LIMIT 100;
END;
$function$;

-- 8) Nhật ký kiểm toán Workspace. Tên người thực hiện/đối tượng chỉ hiện nếu họ VẪN là thành viên của chính
--    Workspace đó (phạm vi Workspace); người đã rời Workspace hiển thị NULL để không lộ hồ sơ cá nhân.
CREATE OR REPLACE FUNCTION public.admin_list_audit_logs(
  p_workspace_id uuid DEFAULT NULL,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  workspace_id uuid,
  workspace_name text,
  action text,
  created_at timestamptz,
  actor_display_name text,
  target_display_name text,
  metadata jsonb,
  total_count bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
BEGIN
  PERFORM private.require_platform_admin();

  RETURN QUERY
  SELECT
    l.id, l.workspace_id, w.name, l.action, l.created_at,
    ap.display_name, tp.display_name, l.metadata,
    pg_catalog.count(*) OVER ()
  FROM public.workspace_audit_logs AS l
  JOIN public.workspaces AS w ON w.id = l.workspace_id
  LEFT JOIN public.workspace_members AS am ON am.workspace_id = l.workspace_id AND am.user_id = l.actor_user_id
  LEFT JOIN public.profiles AS ap ON ap.id = am.user_id
  LEFT JOIN public.workspace_members AS tm ON tm.workspace_id = l.workspace_id AND tm.user_id = l.target_user_id
  LEFT JOIN public.profiles AS tp ON tp.id = tm.user_id
  WHERE p_workspace_id IS NULL OR l.workspace_id = p_workspace_id
  ORDER BY l.created_at DESC, l.id
  LIMIT v_limit OFFSET v_offset;
END;
$function$;

-- 9) Đọc nhật ký truy cập của Platform Admin (minh bạch giữa các quản trị viên).
CREATE OR REPLACE FUNCTION public.admin_list_access_logs(
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  id bigint,
  admin_display_name text,
  workspace_id uuid,
  workspace_name text,
  action text,
  created_at timestamptz,
  total_count bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
BEGIN
  PERFORM private.require_platform_admin();

  RETURN QUERY
  SELECT a.id, p.display_name, a.workspace_id, w.name, a.action, a.created_at, pg_catalog.count(*) OVER ()
  FROM public.platform_admin_access_logs AS a
  LEFT JOIN public.profiles AS p ON p.id = a.admin_user_id
  LEFT JOIN public.workspaces AS w ON w.id = a.workspace_id
  ORDER BY a.created_at DESC, a.id DESC
  LIMIT v_limit OFFSET v_offset;
END;
$function$;

-- 10) Quyền thực thi: chỉ người dùng đã đăng nhập; mỗi hàm tự kiểm tra Platform Admin bên trong.
REVOKE ALL ON FUNCTION public.current_user_is_platform_admin() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_platform_overview() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_list_workspaces(text, text, integer, integer) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_open_workspace(uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_list_workspace_invitations(uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_list_audit_logs(uuid, integer, integer) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_list_access_logs(integer, integer) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.current_user_is_platform_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_platform_overview() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_workspaces(text, text, integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_open_workspace(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_workspace_invitations(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_audit_logs(uuid, integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_access_logs(integer, integer) TO authenticated;
