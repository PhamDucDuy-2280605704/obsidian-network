begin;

select plan(22);

-- MODULE5 QA SELF-CONTAINED AUTH FIXTURES: rls-write-protection
-- Provision all users and existing request rows inside this test transaction.
insert into auth.users (
  id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at, raw_user_meta_data
)
values
  (
    '23200000-0000-4000-8000-000000000001',
    'authenticated',
    'authenticated',
    'obsidian-auth-test-20261122@example.com',
    '',
    now(), now(), now(),
    '{"display_name":"Auth QA"}'::jsonb
  ),
  (
    '23200000-0000-4000-8000-000000000002',
    'authenticated',
    'authenticated',
    'obsidian-auth-test-2-20261122@example.com',
    '',
    now(), now(), now(),
    '{"display_name":"Auth QA 2"}'::jsonb
  ),
  (
    '23200000-0000-4000-8000-000000000003',
    'authenticated',
    'authenticated',
    'obsidian-auth-test-3-20261122@example.com',
    '',
    now(), now(), now(),
    '{"display_name":"Auth QA 3"}'::jsonb
  );

insert into public.account_deletion_requests (user_id)
values
  ('23200000-0000-4000-8000-000000000001'::uuid),
  ('23200000-0000-4000-8000-000000000002'::uuid);

-- Lưu ID của ba tài khoản và hai yêu cầu hiện có.
select set_config(
  'test.qa1_id',
  (select id::text from auth.users
   where email = 'obsidian-auth-test-20261122@example.com'),
  true
);

select set_config(
  'test.qa2_id',
  (select id::text from auth.users
   where email = 'obsidian-auth-test-2-20261122@example.com'),
  true
);

select set_config(
  'test.qa3_id',
  (select id::text from auth.users
   where email = 'obsidian-auth-test-3-20261122@example.com'),
  true
);

select set_config(
  'test.qa1_request_id',
  (select id::text from public.account_deletion_requests
   where user_id = (
     select id from auth.users
     where email = 'obsidian-auth-test-20261122@example.com'
   )
   order by requested_at desc limit 1),
  true
);

select set_config(
  'test.qa2_request_id',
  (select id::text from public.account_deletion_requests
   where user_id = (
     select id from auth.users
     where email = 'obsidian-auth-test-2-20261122@example.com'
   )
   order by requested_at desc limit 1),
  true
);

-- Thiết lập phiên QA2.
select set_config(
  'request.jwt.claim.sub',
  current_setting('test.qa2_id'),
  true
);

select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', current_setting('test.qa2_id'),
    'role', 'authenticated'
  )::text,
  true
);

set local role authenticated;

-- 1-5: Kiểm tra quyền đọc.
select is(
  (select count(*)::integer from public.profiles),
  1,
  'QA2 chỉ nhìn thấy một hồ sơ'
);

select is(
  (select display_name from public.profiles),
  'Auth QA 2',
  'QA2 đọc đúng hồ sơ của mình'
);

select is(
  (select count(*)::integer
   from public.profiles
   where id = current_setting('test.qa1_id')::uuid),
  0,
  'QA2 không thể đọc hồ sơ QA1 bằng ID'
);

select is(
  (select count(*)::integer from public.account_deletion_requests),
  1,
  'QA2 chỉ nhìn thấy yêu cầu của mình'
);

select is(
  (select count(*)::integer
   from public.account_deletion_requests
   where id = current_setting('test.qa1_request_id')::uuid),
  0,
  'QA2 không thể đọc yêu cầu của QA1 bằng ID'
);

-- 6-7: Kiểm tra quyền cập nhật hồ sơ.
select ok(
  has_column_privilege(
    'authenticated',
    'public.profiles',
    'display_name',
    'UPDATE'
  ),
  'Authenticated được phép cập nhật display_name'
);

select ok(
  not has_column_privilege(
    'authenticated',
    'public.profiles',
    'id',
    'UPDATE'
  ),
  'Authenticated không được phép thay đổi ID hồ sơ'
);

-- 8-9: Cho phép tài khoản cập nhật tên của chính mình.
select lives_ok(
  'UPDATE public.profiles
   SET display_name = ''Auth QA 2 RLS TEMP''
   WHERE id = current_setting(''test.qa2_id'')::uuid',
  'QA2 được cập nhật tên hồ sơ của chính mình'
);

select is(
  (select display_name from public.profiles),
  'Auth QA 2 RLS TEMP',
  'Thay đổi tên của QA2 được áp dụng trong transaction'
);

-- 10: Thử sửa hồ sơ QA1 bằng tài khoản QA2.
select lives_ok(
  'UPDATE public.profiles
   SET display_name = ''UNAUTHORIZED CHANGE''
   WHERE id = current_setting(''test.qa1_id'')::uuid',
  'Yêu cầu cập nhật chéo không gây lỗi SQL'
);

-- 11-13: Kiểm tra grants của bảng yêu cầu xóa.
select ok(
  not has_table_privilege(
    'authenticated',
    'public.account_deletion_requests',
    'UPDATE'
  ),
  'Authenticated không có quyền UPDATE yêu cầu xóa'
);

select ok(
  not has_table_privilege(
    'authenticated',
    'public.account_deletion_requests',
    'DELETE'
  ),
  'Authenticated không có quyền DELETE yêu cầu xóa'
);

select ok(
  has_column_privilege(
    'authenticated',
    'public.account_deletion_requests',
    'user_id',
    'INSERT'
  ),
  'Authenticated được cấp INSERT user_id để gửi yêu cầu'
);

-- 14: QA2 giả mạo user_id của QA3 phải bị RLS chặn.
select throws_ok(
  'INSERT INTO public.account_deletion_requests (user_id)
   VALUES (current_setting(''test.qa3_id'')::uuid)',
  '42501',
  null,
  'QA2 không thể tạo yêu cầu dưới danh nghĩa QA3'
);

-- 15: Không được tự duyệt yêu cầu.
select throws_ok(
  'UPDATE public.account_deletion_requests
   SET status = ''approved''
   WHERE id = current_setting(''test.qa2_request_id'')::uuid',
  '42501',
  null,
  'QA2 không thể tự đổi trạng thái yêu cầu'
);

-- 16: Không được tự xóa bản ghi yêu cầu.
select throws_ok(
  'DELETE FROM public.account_deletion_requests
   WHERE id = current_setting(''test.qa2_request_id'')::uuid',
  '42501',
  null,
  'QA2 không thể tự xóa bản ghi yêu cầu'
);

reset role;

-- 17-19: Kiểm tra dữ liệu bằng quyền database admin.
select is(
  (select display_name from public.profiles
   where id = current_setting('test.qa1_id')::uuid),
  'Auth QA',
  'Hồ sơ QA1 không bị thay đổi bởi thao tác của QA2'
);

select is(
  (select count(*)::integer
   from public.account_deletion_requests
   where user_id = current_setting('test.qa2_id')::uuid),
  1,
  'Yêu cầu hiện có của QA2 vẫn nguyên vẹn'
);

select is(
  (select count(*)::integer
   from public.account_deletion_requests
   where user_id = current_setting('test.qa3_id')::uuid),
  0,
  'QA3 chưa bị tạo yêu cầu trái phép'
);

-- Chuyển sang phiên QA3.
select set_config(
  'request.jwt.claim.sub',
  current_setting('test.qa3_id'),
  true
);

select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', current_setting('test.qa3_id'),
    'role', 'authenticated'
  )::text,
  true
);

set local role authenticated;

-- 20-22: QA3 được tự tạo và chỉ xem yêu cầu của mình.
select lives_ok(
  'INSERT INTO public.account_deletion_requests (user_id)
   VALUES (current_setting(''test.qa3_id'')::uuid)',
  'QA3 được tự gửi yêu cầu của chính mình'
);

select is(
  (select count(*)::integer
   from public.account_deletion_requests
   where user_id = current_setting('test.qa3_id')::uuid),
  1,
  'QA3 chỉ nhìn thấy yêu cầu vừa tạo của mình'
);

select is(
  (select count(*)::integer
   from public.account_deletion_requests
   where id = current_setting('test.qa2_request_id')::uuid),
  0,
  'QA3 không thể đọc yêu cầu của QA2'
);

reset role;

select * from finish();

rollback;