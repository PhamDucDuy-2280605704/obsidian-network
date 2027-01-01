
-- ============================================================
-- OBSIDIAN NETWORK
-- PLATFORM ADMIN RLS INTEGRATION TEST
-- Module 6
--
-- Target: Supabase Local / dedicated test database only.
-- All fixture changes are inside one transaction.
-- The transaction is always rolled back.
-- ============================================================

BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path TO extensions, public, auth;

SELECT no_plan();

-- ============================================================
-- 0. TEST HELPERS
-- ============================================================

CREATE SCHEMA qa_test;

-- Collect assertions from the legacy DO-block harness. The table is test-only,
-- and every row is emitted through pgTAP after all role-switching checks.
CREATE TABLE qa_test.results (
  assertion_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  passed boolean NOT NULL,
  description text NOT NULL,
  diagnostic text
);
GRANT INSERT ON qa_test.results TO anon, authenticated, service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA qa_test TO anon, authenticated, service_role;

GRANT USAGE ON SCHEMA qa_test TO anon, authenticated;

CREATE FUNCTION qa_test.act_as(p_user uuid)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  RESET ROLE;
  SET LOCAL ROLE authenticated;

  PERFORM set_config(
    'request.jwt.claim.sub',
    p_user::text,
    true
  );
END;
$$;

CREATE FUNCTION qa_test.act_as_anon()
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  RESET ROLE;
  SET LOCAL ROLE anon;

  PERFORM set_config(
    'request.jwt.claim.sub',
    '',
    true
  );
END;
$$;

CREATE FUNCTION qa_test.act_as_owner()
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  RESET ROLE;

  PERFORM set_config(
    'request.jwt.claim.sub',
    '',
    true
  );
END;
$$;

CREATE FUNCTION qa_test.expect(
  p_label text,
  p_actual anyelement,
  p_expected anyelement
)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  v_passed boolean := p_actual IS NOT DISTINCT FROM p_expected;
  v_diagnostic text;
BEGIN
  IF NOT v_passed THEN
    v_diagnostic := pg_catalog.format('Expected: %s; actual: %s', p_expected, p_actual);
  END IF;

  INSERT INTO qa_test.results (passed, description, diagnostic)
  VALUES (v_passed, p_label, v_diagnostic);

  -- Preserve the NOTICE stream consumed by the existing direct-psql Node test.
  IF v_passed THEN
    RAISE NOTICE 'PASS: %', p_label;
  ELSE
    RAISE NOTICE 'FAIL [%]: %', p_label, v_diagnostic;
  END IF;
END;
$$;

CREATE FUNCTION qa_test.expect_error(
  p_label text,
  p_sql text,
  p_sqlstate text
)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  v_actual_state text;
  v_actual_message text;
  v_passed boolean := false;
  v_diagnostic text;
BEGIN
  BEGIN
    EXECUTE p_sql;
    v_diagnostic := 'Expected SQLSTATE ' || p_sqlstate || ' but the statement succeeded';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS
      v_actual_state = RETURNED_SQLSTATE,
      v_actual_message = MESSAGE_TEXT;
    v_passed := v_actual_state = p_sqlstate;
    IF NOT v_passed THEN
      v_diagnostic := 'Expected SQLSTATE ' || p_sqlstate || '; received ' || v_actual_state || ': ' || v_actual_message;
    END IF;
  END;

  INSERT INTO qa_test.results (passed, description, diagnostic)
  VALUES (v_passed, p_label, v_diagnostic);

  IF v_passed THEN
    RAISE NOTICE 'PASS: %', p_label;
  ELSE
    RAISE NOTICE 'FAIL [%]: %', p_label, v_diagnostic;
  END IF;
END;
$$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA qa_test
TO anon, authenticated;


-- ============================================================
-- 1. TEST FIXTURES AND BASELINE SNAPSHOT
-- ============================================================

DO $$
DECLARE
  oa constant uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  ma constant uuid := '11111111-aaaa-4aaa-8aaa-000000000002';
  ob constant uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  ou constant uuid := 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  ap constant uuid := 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  aq constant uuid := 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

  wa uuid;
  wb uuid;

  r record;
  n bigint;
BEGIN
  -- ----------------------------------------------------------
  -- Create six isolated test identities.
  -- ----------------------------------------------------------

  INSERT INTO auth.users (
    id,
    email,
    email_confirmed_at,
    raw_user_meta_data
  )
  VALUES
    (oa, 'owner.a@example.com', now(), '{"display_name":"Owner A"}'),
    (ma, 'member.a@example.com', now(), '{"display_name":"Member A"}'),
    (ob, 'owner.b@example.com', now(), '{"display_name":"Owner B"}'),
    (ou, 'outsider@example.com', now(), '{"display_name":"Outsider"}'),
    (ap, 'admin.p@example.com', now(), '{"display_name":"Admin P"}'),
    (aq, 'admin.q@example.com', now(), '{"display_name":"Admin Q"}');

  INSERT INTO public.platform_admins (user_id)
  VALUES (ap), (aq);

  -- ----------------------------------------------------------
  -- Snapshot existing database before creating test data.
  --
  -- The local seed may already contain users, workspaces,
  -- invitations, memberships and Platform Admins.
  --
  -- Do not assume the database is empty.
  -- ----------------------------------------------------------

  PERFORM qa_test.act_as(ap);

  SELECT *
  INTO r
  FROM public.admin_platform_overview();

  PERFORM set_config(
    'qa.base_workspaces',
    r.workspaces_total::text,
    true
  );

  PERFORM set_config(
    'qa.base_active_workspaces',
    r.workspaces_active::text,
    true
  );

  PERFORM set_config(
    'qa.base_memberships',
    r.memberships_total::text,
    true
  );

  PERFORM set_config(
    'qa.base_pending_invitations',
    r.pending_invitations::text,
    true
  );

  PERFORM set_config(
    'qa.base_platform_admins',
    (r.platform_admins - 2)::text,
    true
  );

  SELECT count(*)
  INTO n
  FROM public.admin_list_workspaces(NULL, 'archived');

  PERFORM set_config(
    'qa.base_archived_workspaces',
    n::text,
    true
  );

  RAISE NOTICE
    'BASELINE: workspaces=%, active=%, memberships=%, pending_invitations=%, platform_admins=%, archived=%',
    r.workspaces_total,
    r.workspaces_active,
    r.memberships_total,
    r.pending_invitations,
    r.platform_admins - 2,
    n;

  -- ----------------------------------------------------------
  -- Create two isolated workspaces.
  -- ----------------------------------------------------------

  PERFORM qa_test.act_as(oa);

  wa := public.create_workspace(
    'Alpha Studio',
    'qa-module6-alpha-studio',
    'Workspace A'
  );

  PERFORM qa_test.act_as(ob);

  wb := public.create_workspace(
    'Beta Labs',
    'qa-module6-beta-labs',
    'Workspace B'
  );

  PERFORM qa_test.act_as_owner();

  INSERT INTO public.workspace_members (
    workspace_id,
    user_id,
    role
  )
  VALUES (
    wa,
    ma,
    'member'
  );

  -- ----------------------------------------------------------
  -- Create one invitation.
  -- ----------------------------------------------------------

  PERFORM qa_test.act_as(oa);

  PERFORM public.create_workspace_invitation(
    wa,
    'Guest.Person@Example.com',
    'viewer',
    repeat('a', 64)
  );

  PERFORM qa_test.act_as_owner();

  -- Private account deletion data.
  INSERT INTO public.account_deletion_requests (user_id)
  VALUES (oa);

  -- Save test Workspace IDs for subsequent assertions.
  PERFORM set_config('qa.wa', wa::text, true);
  PERFORM set_config('qa.wb', wb::text, true);

  RAISE NOTICE 'PASS: Test fixtures created';
END;
$$;


-- ============================================================
-- A. PLATFORM ADMIN IDENTITY
-- ============================================================

DO $$
DECLARE
  oa constant uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  ou constant uuid := 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  ap constant uuid := 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
BEGIN
  PERFORM qa_test.act_as(ap);

  PERFORM qa_test.expect(
    'A1 Platform Admin được nhận diện',
    public.current_user_is_platform_admin(),
    true
  );

  PERFORM qa_test.act_as(oa);

  PERFORM qa_test.expect(
    'A2 Owner Workspace không phải Platform Admin',
    public.current_user_is_platform_admin(),
    false
  );

  PERFORM qa_test.act_as(ou);

  PERFORM qa_test.expect(
    'A3 người dùng thường không phải Platform Admin',
    public.current_user_is_platform_admin(),
    false
  );

  PERFORM qa_test.act_as_anon();

  PERFORM qa_test.expect_error(
    'A4 khách chưa đăng nhập không gọi được hàm',
    'SELECT public.current_user_is_platform_admin()',
    '42501'
  );

  PERFORM qa_test.act_as_owner();
END;
$$;


-- ============================================================
-- B. NORMAL USERS CANNOT CALL ADMIN RPC
-- ============================================================

DO $$
DECLARE
  oa constant uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  ou constant uuid := 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

  wa uuid := current_setting('qa.wa')::uuid;

  u uuid;
  calls text[];
  c text;
BEGIN
  calls := ARRAY[
    'SELECT * FROM public.admin_platform_overview()',
    'SELECT * FROM public.admin_list_workspaces()',
    format('SELECT * FROM public.admin_open_workspace(%L)', wa),
    format('SELECT * FROM public.admin_list_workspace_invitations(%L)', wa),
    'SELECT * FROM public.admin_list_audit_logs()',
    'SELECT * FROM public.admin_list_access_logs()'
  ];

  FOREACH u IN ARRAY ARRAY[ou, oa] LOOP
    PERFORM qa_test.act_as(u);

    FOREACH c IN ARRAY calls LOOP
      PERFORM qa_test.expect_error(
        'B ' ||
        CASE WHEN u = oa THEN 'Owner' ELSE 'người ngoài' END ||
        ' bị từ chối: ' || split_part(c, '(', 1),
        c,
        '42501'
      );
    END LOOP;
  END LOOP;

  PERFORM qa_test.act_as_anon();

  FOREACH c IN ARRAY calls LOOP
    PERFORM qa_test.expect_error(
      'B khách chưa đăng nhập bị từ chối: ' ||
      split_part(c, '(', 1),
      c,
      '42501'
    );
  END LOOP;

  PERFORM qa_test.act_as_owner();
END;
$$;


-- ============================================================
-- C. PLATFORM ADMIN READS THE WHOLE PLATFORM
-- ============================================================

DO $$
DECLARE
  ap constant uuid := 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

  r record;
  n bigint;
BEGIN
  PERFORM qa_test.act_as(ap);

  SELECT *
  INTO r
  FROM public.admin_platform_overview();

  -- Expected counts = existing database baseline + test fixtures.

  PERFORM qa_test.expect(
    'C1 tổng Workspace',
    r.workspaces_total,
    current_setting('qa.base_workspaces')::bigint + 2
  );

  PERFORM qa_test.expect(
    'C2 Workspace đang hoạt động',
    r.workspaces_active,
    current_setting('qa.base_active_workspaces')::bigint + 2
  );

  PERFORM qa_test.expect(
    'C3 tổng membership',
    r.memberships_total,
    current_setting('qa.base_memberships')::bigint + 3
  );

  PERFORM qa_test.expect(
    'C4 lời mời đang chờ',
    r.pending_invitations,
    current_setting('qa.base_pending_invitations')::bigint + 1
  );

  PERFORM qa_test.expect(
    'C5 số Platform Admin',
    r.platform_admins,
    current_setting('qa.base_platform_admins')::bigint + 2
  );

  SELECT count(*)
  INTO n
  FROM public.admin_list_workspaces();

  PERFORM qa_test.expect(
    'C6 danh sách thấy cả Workspace mình không là thành viên',
    n,
    current_setting('qa.base_workspaces')::bigint + 2
  );

  SELECT count(*)
  INTO n
  FROM public.admin_list_workspaces('qa-module6-alpha-studio');

  PERFORM qa_test.expect(
    'C7 tìm theo slug Alpha duy nhất',
    n,
    1::bigint
  );

  SELECT count(*)
  INTO n
  FROM public.admin_list_workspaces('qa-module6-beta-labs');

  PERFORM qa_test.expect(
    'C8 tìm theo slug Beta duy nhất',
    n,
    1::bigint
  );

  SELECT count(*)
  INTO n
  FROM public.admin_list_workspaces('%');

  PERFORM qa_test.expect(
    'C9 ký tự % không bị coi là ký tự đại diện',
    n,
    0::bigint
  );

  SELECT count(*)
  INTO n
  FROM public.admin_list_workspaces(NULL, 'archived');

  PERFORM qa_test.expect(
    'C10 lọc trạng thái archived không làm thay đổi dữ liệu nền',
    n,
    current_setting('qa.base_archived_workspaces')::bigint
  );

  PERFORM qa_test.expect_error(
    'C11 trạng thái lọc không hợp lệ bị từ chối',
    $q$SELECT * FROM public.admin_list_workspaces(NULL, 'deleted')$q$,
    '22023'
  );

  SELECT count(*)
  INTO n
  FROM public.admin_list_workspaces(NULL, NULL, 1, 0);

  PERFORM qa_test.expect(
    'C12 phân trang limit=1',
    n,
    1::bigint
  );

  SELECT max(total_count)
  INTO n
  FROM public.admin_list_workspaces(NULL, NULL, 1, 0);

  PERFORM qa_test.expect(
    'C13 total_count vẫn là tổng thật khi phân trang',
    n,
    current_setting('qa.base_workspaces')::bigint + 2
  );

  PERFORM qa_test.act_as_owner();
END;
$$;


-- ============================================================
-- D. ACCESS LOG WHEN ADMIN OPENS A WORKSPACE
-- ============================================================

DO $$
DECLARE
  ap constant uuid := 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  aq constant uuid := 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
  ou constant uuid := 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

  wb uuid := current_setting('qa.wb')::uuid;

  before_n bigint;
  after_n bigint;
  n bigint;
  r record;
BEGIN
  SELECT count(*)
  INTO before_n
  FROM public.platform_admin_access_logs;

  PERFORM qa_test.act_as(ap);

  SELECT *
  INTO r
  FROM public.admin_open_workspace(wb);

  PERFORM qa_test.expect(
    'D1 mở Workspace không phải thành viên trả về đúng dữ liệu',
    r.name,
    'Beta Labs'
  );

  PERFORM qa_test.expect(
    'D2 có số thành viên',
    r.member_count,
    1::bigint
  );

  SELECT count(*)
  INTO n
  FROM public.admin_open_workspace(
    '99999999-9999-4999-8999-999999999999'
  );

  PERFORM qa_test.expect(
    'D3 Workspace không tồn tại trả về 0 dòng',
    n,
    0::bigint
  );

  PERFORM qa_test.act_as(ou);

  PERFORM qa_test.expect_error(
    'D4 người thường mở Workspace bị từ chối',
    format(
      'SELECT * FROM public.admin_open_workspace(%L)',
      wb
    ),
    '42501'
  );

  PERFORM qa_test.act_as_owner();

  SELECT count(*)
  INTO after_n
  FROM public.platform_admin_access_logs;

  PERFORM qa_test.expect(
    'D5 đúng 1 dòng nhật ký (chỉ lần mở thành công)',
    after_n - before_n,
    1::bigint
  );

  PERFORM qa_test.expect(
    'D6 nhật ký ghi đúng admin',
    (
      SELECT admin_user_id
      FROM public.platform_admin_access_logs
      ORDER BY id DESC
      LIMIT 1
    ),
    ap
  );

  PERFORM qa_test.act_as(aq);

  SELECT *
  INTO r
  FROM public.admin_list_access_logs()
  LIMIT 1;

  PERFORM qa_test.expect(
    'D7 admin khác đọc được nhật ký và thấy tên admin đã mở',
    r.admin_display_name,
    'Admin P'
  );

  PERFORM qa_test.expect(
    'D8 nhật ký có tên Workspace',
    r.workspace_name,
    'Beta Labs'
  );

  PERFORM qa_test.act_as_owner();
END;
$$;


-- ============================================================
-- E. INVITATION EMAIL MASKING
-- ============================================================

DO $$
DECLARE
  ap constant uuid := 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

  wa uuid := current_setting('qa.wa')::uuid;

  r record;
  cols text;
BEGIN
  PERFORM qa_test.act_as(ap);

  SELECT *
  INTO r
  FROM public.admin_list_workspace_invitations(wa);

  PERFORM qa_test.expect(
    'E1 email lời mời đã che',
    r.masked_email,
    'g***@example.com'
  );

  PERFORM qa_test.expect(
    'E2 không lộ phần tên đầy đủ',
    position('guest' IN lower(r.masked_email)),
    0
  );

  PERFORM qa_test.act_as_owner();

  SELECT pg_get_function_result(
    'public.admin_list_workspace_invitations(uuid)'::regprocedure
  )
  INTO cols;

  PERFORM qa_test.expect(
    'E3 kết quả không có cột token hash',
    position('token' IN lower(cols)),
    0
  );
END;
$$;


-- ============================================================
-- F. AUDIT LOG IDENTITY PRIVACY
-- ============================================================

DO $$
DECLARE
  oa constant uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  ou constant uuid := 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  ap constant uuid := 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

  wa uuid := current_setting('qa.wa')::uuid;

  r record;
  n bigint;
BEGIN
  -- Create an event about a person who is not a Workspace member.

  INSERT INTO public.workspace_audit_logs (
    workspace_id,
    actor_user_id,
    target_user_id,
    action,
    metadata
  )
  VALUES (
    wa,
    oa,
    ou,
    'member_removed',
    '{}'::jsonb
  );

  PERFORM qa_test.act_as(ap);

  SELECT *
  INTO r
  FROM public.admin_list_audit_logs(wa)
  WHERE action = 'member_removed';

  PERFORM qa_test.expect(
    'F1 người thực hiện còn là thành viên: hiện tên',
    r.actor_display_name,
    'Owner A'
  );

  PERFORM qa_test.expect(
    'F2 đối tượng đã rời Workspace: KHÔNG lộ tên',
    r.target_display_name,
    NULL::text
  );

  SELECT count(*)
  INTO n
  FROM public.admin_list_audit_logs(NULL, 500, 0);

  PERFORM qa_test.expect(
    'F3 giới hạn tối đa 100 dòng mỗi lần',
    (n <= 100),
    true
  );

  PERFORM qa_test.act_as_owner();
END;
$$;


-- ============================================================
-- G. PLATFORM ADMIN MUST NOT MUTATE WORKSPACES
-- ============================================================

DO $$
DECLARE
  oa constant uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  ma constant uuid := '11111111-aaaa-4aaa-8aaa-000000000002';
  ap constant uuid := 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

  wa uuid := current_setting('qa.wa')::uuid;

  inv uuid;
  sqls text[];
  s text;
BEGIN
  SELECT id
  INTO inv
  FROM public.workspace_invitations
  WHERE workspace_id = wa
  LIMIT 1;

  PERFORM qa_test.act_as(ap);

  -- Direct SQL mutations must be rejected.

  sqls := ARRAY[
    format(
      'UPDATE public.workspaces SET name = %L WHERE id = %L',
      'Hacked',
      wa
    ),
    format(
      'DELETE FROM public.workspaces WHERE id = %L',
      wa
    ),
    format(
      'INSERT INTO public.workspace_members (workspace_id, user_id, role) VALUES (%L, %L, %L)',
      wa,
      ap,
      'owner'
    ),
    format(
      'UPDATE public.workspace_members SET role = %L WHERE workspace_id = %L',
      'owner',
      wa
    ),
    format(
      'DELETE FROM public.workspace_members WHERE workspace_id = %L',
      wa
    ),
    format(
      'INSERT INTO public.workspace_audit_logs (workspace_id, actor_user_id, action) VALUES (%L, %L, %L)',
      wa,
      ap,
      'workspace_created'
    ),
    format(
      'DELETE FROM public.workspace_audit_logs WHERE workspace_id = %L',
      wa
    )
  ];

  FOREACH s IN ARRAY sqls LOOP
    PERFORM qa_test.expect_error(
      'G ghi trực tiếp bị chặn: ' || left(s, 48),
      s,
      '42501'
    );
  END LOOP;

  -- Workspace mutation RPCs must also reject a Platform Admin
  -- who is not the Workspace Owner.

  sqls := ARRAY[
    format(
      'SELECT public.update_workspace_details(%L, %L, %L)',
      wa,
      'Hacked',
      'x'
    ),
    format(
      'SELECT public.change_workspace_slug(%L, %L)',
      wa,
      'hacked'
    ),
    format(
      'SELECT public.change_workspace_member_role(%L, %L, %L)',
      wa,
      ma,
      'viewer'
    ),
    format(
      'SELECT public.remove_workspace_member(%L, %L)',
      wa,
      ma
    ),
    format(
      'SELECT public.transfer_workspace_owner(%L, %L)',
      wa,
      ap
    ),
    format(
      'SELECT public.archive_workspace(%L)',
      wa
    ),
    format(
      'SELECT public.restore_workspace(%L)',
      wa
    ),
    format(
      'SELECT public.create_workspace_invitation(%L, %L, %L, %L)',
      wa,
      'x@example.com',
      'member',
      repeat('b', 64)
    ),
    format(
      'SELECT public.revoke_workspace_invitation(%L, %L)',
      wa,
      inv
    ),
    format(
      'SELECT * FROM public.resend_workspace_invitation(%L, %L, %L)',
      wa,
      inv,
      repeat('c', 64)
    )
  ];

  FOREACH s IN ARRAY sqls LOOP
    PERFORM qa_test.expect_error(
      'G RPC ghi bị từ chối cho admin không phải Owner: ' ||
      split_part(s, '(', 1),
      s,
      '42501'
    );
  END LOOP;

  PERFORM qa_test.act_as_owner();

  PERFORM qa_test.expect(
    'G Workspace A không bị đổi',
    (
      SELECT name
      FROM public.workspaces
      WHERE id = wa
    ),
    'Alpha Studio'
  );

  PERFORM qa_test.expect(
    'G Workspace A vẫn còn đủ thành viên',
    (
      SELECT count(*)
      FROM public.workspace_members
      WHERE workspace_id = wa
    ),
    2::bigint
  );

  PERFORM qa_test.expect(
    'G Owner không đổi',
    (
      SELECT user_id
      FROM public.workspace_members
      WHERE workspace_id = wa
        AND role = 'owner'
    ),
    oa
  );
END;
$$;


-- ============================================================
-- H. PLATFORM ADMIN MUST NOT READ OTHER USERS' PRIVATE DATA
-- ============================================================

DO $$
DECLARE
  ap constant uuid := 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

  n bigint;
  total bigint;
BEGIN
  -- Ensure test environment contains notification data.

  SELECT count(*)
  INTO total
  FROM public.notifications;

  PERFORM qa_test.expect(
    'H0 (tiền đề) có thông báo của người khác trong database',
    (total > 0),
    true
  );

  PERFORM qa_test.act_as(ap);

  SELECT count(*)
  INTO n
  FROM public.notifications;

  PERFORM qa_test.expect(
    'H1 không đọc được inbox thông báo của người khác',
    n,
    0::bigint
  );

  SELECT count(*)
  INTO n
  FROM public.notification_preferences;

  PERFORM qa_test.expect(
    'H2 chỉ thấy tùy chọn thông báo của chính mình',
    n,
    1::bigint
  );

  SELECT count(*)
  INTO n
  FROM public.profiles;

  PERFORM qa_test.expect(
    'H3 chỉ thấy hồ sơ của chính mình',
    n,
    1::bigint
  );

  SELECT count(*)
  INTO n
  FROM public.account_deletion_requests;

  PERFORM qa_test.expect(
    'H4 không đọc được yêu cầu xóa tài khoản của người khác',
    n,
    0::bigint
  );

  SELECT count(*)
  INTO n
  FROM public.list_my_notifications();

  PERFORM qa_test.expect(
    'H5 list_my_notifications chỉ là inbox của chính admin',
    n,
    0::bigint
  );

  PERFORM qa_test.expect(
    'H6 số chưa đọc chỉ của chính admin',
    public.count_my_unread_notifications(),
    0
  );

  PERFORM qa_test.act_as_owner();
END;
$$;


-- ============================================================
-- I. PLATFORM ADMIN MUST NOT GRANT PRIVILEGES OR ACCESS
--    SENSITIVE TABLES DIRECTLY
-- ============================================================

DO $$
DECLARE
  ap constant uuid := 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  ou constant uuid := 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
BEGIN
  PERFORM qa_test.act_as(ou);

  PERFORM qa_test.expect_error(
    'I1 người dùng không tự cấp Platform Admin',
    format(
      'INSERT INTO public.platform_admins (user_id) VALUES (%L)',
      ou
    ),
    '42501'
  );

  PERFORM qa_test.expect_error(
    'I2 người dùng không đọc được bảng platform_admins',
    'SELECT * FROM public.platform_admins',
    '42501'
  );

  PERFORM qa_test.act_as(ap);

  PERFORM qa_test.expect_error(
    'I3 Platform Admin cũng không đọc trực tiếp bảng platform_admins',
    'SELECT * FROM public.platform_admins',
    '42501'
  );

  PERFORM qa_test.expect_error(
    'I4 Platform Admin không đọc trực tiếp nhật ký truy cập',
    'SELECT * FROM public.platform_admin_access_logs',
    '42501'
  );

  PERFORM qa_test.expect_error(
    'I5 Platform Admin không tự ghi nhật ký truy cập',
    format(
      'INSERT INTO public.platform_admin_access_logs (admin_user_id, action) VALUES (%L, %L)',
      ap,
      'view_workspace'
    ),
    '42501'
  );

  PERFORM qa_test.expect_error(
    'I6 Platform Admin không xóa nhật ký truy cập',
    'DELETE FROM public.platform_admin_access_logs',
    '42501'
  );

  PERFORM qa_test.act_as_owner();
END;
$$;


-- ============================================================
-- J. PREVENT REMOVING THE LAST PLATFORM ADMIN
-- ============================================================

DO $$
DECLARE
  ap constant uuid := 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  aq constant uuid := 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

  n bigint;
BEGIN
  PERFORM qa_test.act_as_owner();

  -- Isolate the final-admin test from seeded Admin accounts.
  --
  -- Two test Admins already exist.
  -- Existing seed Admin memberships are temporarily removed
  -- inside this transaction and restored by ROLLBACK.

  DELETE FROM public.platform_admins
  WHERE user_id NOT IN (ap, aq);

  SELECT count(*)
  INTO n
  FROM public.platform_admins;

  PERFORM qa_test.expect(
    'J0 chỉ còn hai Platform Admin fixture để kiểm tra',
    n,
    2::bigint
  );

  PERFORM qa_test.expect_error(
    'J1 không xóa hết Platform Admin trong một lệnh',
    'DELETE FROM public.platform_admins',
    '23514'
  );

  PERFORM qa_test.expect_error(
    'J2 không TRUNCATE bảng Platform Admin',
    'TRUNCATE public.platform_admins',
    '23514'
  );

  DELETE FROM public.platform_admins
  WHERE user_id = ap;

  PERFORM qa_test.expect(
    'J3 xóa một admin khi còn admin khác là được',
    (
      SELECT count(*)
      FROM public.platform_admins
    ),
    1::bigint
  );

  PERFORM qa_test.expect_error(
    'J4 không xóa Platform Admin cuối cùng',
    format(
      'DELETE FROM public.platform_admins WHERE user_id = %L',
      aq
    ),
    '23514'
  );

  PERFORM qa_test.expect(
    'J5 vẫn còn đúng 1 admin',
    (
      SELECT count(*)
      FROM public.platform_admins
    ),
    1::bigint
  );

  INSERT INTO public.platform_admins (user_id)
  VALUES (ap);
END;
$$;


-- ============================================================
-- K. WORKSPACE ISOLATION MUST REMAIN INTACT
-- ============================================================

DO $$
DECLARE
  oa constant uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  ou constant uuid := 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  ap constant uuid := 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

  wa uuid := current_setting('qa.wa')::uuid;
  wb uuid := current_setting('qa.wb')::uuid;

  n bigint;
BEGIN
  PERFORM qa_test.act_as(oa);

  SELECT count(*)
  INTO n
  FROM public.workspaces;

  PERFORM qa_test.expect(
    'K1 Owner A chỉ thấy Workspace của mình',
    n,
    1::bigint
  );

  PERFORM qa_test.expect_error(
    'K2 Owner A không đọc được thành viên Workspace B',
    format(
      'SELECT * FROM public.list_workspace_members(%L)',
      wb
    ),
    '42501'
  );

  PERFORM qa_test.act_as(ou);

  SELECT count(*)
  INTO n
  FROM public.workspaces;

  PERFORM qa_test.expect(
    'K3 người ngoài không thấy Workspace nào',
    n,
    0::bigint
  );

  PERFORM qa_test.act_as(ap);

  SELECT count(*)
  INTO n
  FROM public.workspaces;

  PERFORM qa_test.expect(
    'K4 Platform Admin đọc được mọi Workspace qua RLS',
    n,
    current_setting('qa.base_workspaces')::bigint + 2
  );

  PERFORM qa_test.expect(
    'K5 Platform Admin đọc được thành viên Workspace A',
    (
      SELECT count(*)
      FROM public.list_workspace_members(wa)
    ),
    2::bigint
  );

  PERFORM qa_test.act_as_owner();
END;
$$;


-- ============================================================
-- FINALIZE
-- ============================================================

RESET ROLE;

DO $$
BEGIN
  RAISE NOTICE 'TẤT CẢ KHẲNG ĐỊNH ĐỀU ĐẠT';
END;
$$;

-- Emit standard pgTAP assertions and its final plan after every test role is reset.
RESET ROLE;
SELECT ok(passed, description)
FROM qa_test.results
ORDER BY assertion_id;

DO $$
DECLARE
  v_failures bigint;
BEGIN
  SELECT pg_catalog.count(*) INTO v_failures
  FROM qa_test.results
  WHERE NOT passed;

  IF v_failures = 0 THEN
    RAISE NOTICE 'TẤT CẢ KHẲNG ĐỊNH ĐỀU ĐẠT';
  ELSE
    RAISE NOTICE 'FAIL: % Platform Admin RLS assertion(s) failed', v_failures;
  END IF;
END;
$$;

SELECT * FROM finish();

-- Absolutely no fixture data is retained.
ROLLBACK;
