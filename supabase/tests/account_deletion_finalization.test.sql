
-- OBSIDIAN NETWORK: deletion-request finalization pgTAP tests.
-- Delete the Auth user to exercise the real ON DELETE SET NULL foreign-key behavior.

BEGIN;

SELECT no_plan();

-- ============================================================
-- TEST 1: Tạo yêu cầu xóa tài khoản và token xác nhận email chưa sử dụng
-- ============================================================

INSERT INTO auth.users (
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  created_at,
  updated_at
) VALUES (
  '72000000-0000-4000-8000-000000000001',
  'authenticated',
  'authenticated',
  'v5-deletion@example.test',
  '',
  pg_catalog.now(),
  pg_catalog.now(),
  pg_catalog.now()
);

INSERT INTO public.account_deletion_requests (
  id,
  user_id,
  status
) VALUES (
  '72000000-0000-4000-8000-000000000002',
  '72000000-0000-4000-8000-000000000001',
  'requested'
);

INSERT INTO public.account_deletion_confirmations (
  request_id,
  token_hash,
  expires_at,
  attempted_at,
  sent_at,
  confirmed_at
) VALUES (
  '72000000-0000-4000-8000-000000000002',
  pg_catalog.repeat('7', 64),
  pg_catalog.now() + interval '30 minutes',
  pg_catalog.now(),
  pg_catalog.now(),
  NULL
);

-- ============================================================
-- TEST 2: Kiểm tra quyền EXECUTE của RPC
-- Chỉ service_role được phép gọi function.
-- ============================================================

SELECT ok(
  NOT pg_catalog.has_function_privilege(
    'anon',
    'public.complete_account_deletion_request(uuid)'::regprocedure,
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'authenticated',
    'public.complete_account_deletion_request(uuid)'::regprocedure,
    'EXECUTE'
  )
  AND pg_catalog.has_function_privilege(
    'service_role',
    'public.complete_account_deletion_request(uuid)'::regprocedure,
    'EXECUTE'
  ),
  'Deletion finalization RPC is executable only by service_role'
);

-- ============================================================
-- TEST 3: SECURITY DEFINER và search_path rỗng
-- LƯU Ý: search_path="" không có dấu backslash.
-- ============================================================

SELECT ok(
  (
    SELECT
      p.prosecdef
      AND COALESCE(p.proconfig, ARRAY[]::text[])
          @> ARRAY['search_path=""']
    FROM pg_catalog.pg_proc AS p
    WHERE p.oid =
      'public.complete_account_deletion_request(uuid)'::regprocedure
  ),
  'Deletion finalization RPC is SECURITY DEFINER with an empty search_path'
);

-- ============================================================
-- TEST 3A: Claim yêu cầu requested trước khi xóa Auth user
-- ============================================================

SET LOCAL ROLE service_role;

SELECT is(
  (SELECT pg_catalog.count(*) FROM public.claim_account_deletion_request(pg_catalog.repeat('7', 64))),
  1::bigint,
  'A requested account deletion is atomically claimed before Auth deletion'
);

RESET ROLE;

SELECT is(
  (SELECT status FROM public.account_deletion_requests WHERE id = '72000000-0000-4000-8000-000000000002'),
  'deleting'::text,
  'The request enters deleting before the Auth user is removed'
);

-- ============================================================
-- TEST 4: Không được finalize khi Auth user vẫn còn liên kết
-- ============================================================

SET LOCAL ROLE service_role;

SELECT is(
  public.complete_account_deletion_request(
    '72000000-0000-4000-8000-000000000002'
  ),
  false,
  'Finalization refuses while the Auth user is still linked to the request'
);

RESET ROLE;

-- ============================================================
-- TEST 5: Xóa Auth user thực tế
-- Kiểm tra ON DELETE SET NULL.
-- ============================================================

DELETE FROM auth.users
WHERE id = '72000000-0000-4000-8000-000000000001';

SELECT is(
  (
    SELECT user_id
    FROM public.account_deletion_requests
    WHERE id = '72000000-0000-4000-8000-000000000002'
  ),
  NULL::uuid,
  'Auth deletion retains the request and detaches its user reference'
);

-- ============================================================
-- TEST 6: Finalize sau khi Auth user bị xóa
-- ============================================================

SET LOCAL ROLE service_role;

SELECT is(
  public.complete_account_deletion_request(
    '72000000-0000-4000-8000-000000000002'
  ),
  true,
  'Finalization closes the request after Auth deletion and email confirmation'
);

RESET ROLE;

SELECT is(
  (
    SELECT status
    FROM public.account_deletion_requests
    WHERE id = '72000000-0000-4000-8000-000000000002'
  ),
  'fulfilled'::text,
  'The retained request reaches the fulfilled terminal state'
);

SELECT is(
  (SELECT token_hash FROM public.account_deletion_confirmations WHERE request_id = '72000000-0000-4000-8000-000000000002'),
  pg_catalog.repeat('7', 64),
  'The consumed token hash remains as an idempotency proof after successful deletion'
);

SELECT is(
  (
    SELECT expires_at
    FROM public.account_deletion_confirmations
    WHERE request_id = '72000000-0000-4000-8000-000000000002'
  ),
  NULL::timestamptz,
  'The consumed token expiry is cleared after successful deletion'
);

-- ============================================================
-- TEST 7: Finalization phải idempotent
-- Gọi lại sau khi đã fulfilled vẫn trả true.
-- ============================================================

SET LOCAL ROLE service_role;

SELECT is(
  public.complete_account_deletion_request(
    '72000000-0000-4000-8000-000000000002'
  ),
  true,
  'Finalization is idempotent after the request is fulfilled'
);

RESET ROLE;

-- ============================================================
-- TEST 8: Không finalize nếu email chưa được xác nhận
-- ============================================================

INSERT INTO auth.users (
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  created_at,
  updated_at
) VALUES (
  '72000000-0000-4000-8000-000000000003',
  'authenticated',
  'authenticated',
  'v5-deletion-unconfirmed@example.test',
  '',
  pg_catalog.now(),
  pg_catalog.now(),
  pg_catalog.now()
);

INSERT INTO public.account_deletion_requests (
  id,
  user_id,
  status
) VALUES (
  '72000000-0000-4000-8000-000000000004',
  '72000000-0000-4000-8000-000000000003',
  'requested'
);

INSERT INTO public.account_deletion_confirmations (
  request_id,
  token_hash,
  expires_at,
  attempted_at,
  sent_at,
  confirmed_at
) VALUES (
  '72000000-0000-4000-8000-000000000004',
  pg_catalog.repeat('8', 64),
  pg_catalog.now() + interval '30 minutes',
  pg_catalog.now(),
  pg_catalog.now(),
  NULL
);

DELETE FROM auth.users
WHERE id = '72000000-0000-4000-8000-000000000003';

SET LOCAL ROLE service_role;

SELECT is(
  public.complete_account_deletion_request(
    '72000000-0000-4000-8000-000000000004'
  ),
  false,
  'Finalization refuses a request without a confirmed email token'
);

RESET ROLE;

SELECT is(
  (
    SELECT status
    FROM public.account_deletion_requests
    WHERE id = '72000000-0000-4000-8000-000000000004'
  ),
  'requested'::text,
  'An unconfirmed request is not moved to fulfilled'
);

-- ============================================================
-- TEST 9: Không tự động finalize trạng thái under_review
-- ============================================================

INSERT INTO auth.users (
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  created_at,
  updated_at
) VALUES (
  '72000000-0000-4000-8000-000000000005',
  'authenticated',
  'authenticated',
  'v5-deletion-review@example.test',
  '',
  pg_catalog.now(),
  pg_catalog.now(),
  pg_catalog.now()
);

INSERT INTO public.account_deletion_requests (
  id,
  user_id,
  status
) VALUES (
  '72000000-0000-4000-8000-000000000006',
  '72000000-0000-4000-8000-000000000005',
  'under_review'
);

INSERT INTO public.account_deletion_confirmations (
  request_id,
  token_hash,
  expires_at,
  attempted_at,
  sent_at,
  confirmed_at
) VALUES (
  '72000000-0000-4000-8000-000000000006',
  pg_catalog.repeat('9', 64),
  pg_catalog.now() + interval '30 minutes',
  pg_catalog.now(),
  pg_catalog.now(),
  pg_catalog.now()
);

DELETE FROM auth.users
WHERE id = '72000000-0000-4000-8000-000000000005';

SET LOCAL ROLE service_role;

SELECT is(
  public.complete_account_deletion_request(
    '72000000-0000-4000-8000-000000000006'
  ),
  false,
  'Self-service finalization refuses a request already moved into under_review'
);

RESET ROLE;

SELECT is(
  (
    SELECT status
    FROM public.account_deletion_requests
    WHERE id = '72000000-0000-4000-8000-000000000006'
  ),
  'under_review'::text,
  'A review-state request remains untouched by self-service finalization'
);

-- ============================================================
-- TEST 10: Không finalize nếu token hết hạn trước confirmed_at
-- ============================================================

INSERT INTO auth.users (
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  created_at,
  updated_at
) VALUES (
  '72000000-0000-4000-8000-000000000007',
  'authenticated',
  'authenticated',
  'v5-deletion-expired@example.test',
  '',
  pg_catalog.now(),
  pg_catalog.now(),
  pg_catalog.now()
);

INSERT INTO public.account_deletion_requests (
  id,
  user_id,
  status
) VALUES (
  '72000000-0000-4000-8000-000000000008',
  '72000000-0000-4000-8000-000000000007',
  'requested'
);

INSERT INTO public.account_deletion_confirmations (
  request_id,
  token_hash,
  expires_at,
  attempted_at,
  sent_at,
  confirmed_at
) VALUES (
  '72000000-0000-4000-8000-000000000008',
  pg_catalog.repeat('a', 64),
  pg_catalog.now() - interval '1 minute',
  pg_catalog.now(),
  pg_catalog.now(),
  pg_catalog.now()
);

DELETE FROM auth.users
WHERE id = '72000000-0000-4000-8000-000000000007';

SET LOCAL ROLE service_role;

SELECT is(
  public.complete_account_deletion_request(
    '72000000-0000-4000-8000-000000000008'
  ),
  false,
  'Finalization refuses a confirmation consumed at or after token expiry'
);

RESET ROLE;

SELECT is(
  (
    SELECT status
    FROM public.account_deletion_requests
    WHERE id = '72000000-0000-4000-8000-000000000008'
  ),
  'requested'::text,
  'An expired confirmation does not fulfill the request'
);

-- ============================================================
-- FINISH
-- ============================================================

SELECT * FROM finish();

ROLLBACK;
