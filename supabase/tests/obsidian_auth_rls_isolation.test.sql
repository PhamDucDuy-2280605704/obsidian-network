begin;

select plan(12);

-- MODULE5 QA SELF-CONTAINED AUTH FIXTURES: rls-isolation
-- Each test file provisions and rolls back its own users and request rows.
insert into auth.users (
  id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at, raw_user_meta_data
)
values
  (
    '23100000-0000-4000-8000-000000000001',
    'authenticated',
    'authenticated',
    'obsidian-auth-test-20261122@example.com',
    '',
    now(), now(), now(),
    '{"display_name":"Auth QA"}'::jsonb
  ),
  (
    '23100000-0000-4000-8000-000000000002',
    'authenticated',
    'authenticated',
    'obsidian-auth-test-2-20261122@example.com',
    '',
    now(), now(), now(),
    '{"display_name":"Auth QA 2"}'::jsonb
  ),
  (
    '23100000-0000-4000-8000-000000000003',
    'authenticated',
    'authenticated',
    'obsidian-auth-test-3-20261122@example.com',
    '',
    now(), now(), now(),
    '{"display_name":"Auth QA 3"}'::jsonb
  );

insert into public.account_deletion_requests (user_id)
values
  ('23100000-0000-4000-8000-000000000001'::uuid),
  ('23100000-0000-4000-8000-000000000002'::uuid);

-- AUTH QA 2
select set_config(
  'request.jwt.claim.sub',
  (select id::text from auth.users
   where email = 'obsidian-auth-test-2-20261122@example.com'),
  true
);

select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub',
    (select id::text from auth.users
     where email = 'obsidian-auth-test-2-20261122@example.com'),
    'role',
    'authenticated'
  )::text,
  true
);

set local role authenticated;

select is(
  (select count(*)::integer from public.profiles),
  1,
  'QA2 chỉ nhìn thấy một hồ sơ'
);

select is(
  (select display_name from public.profiles),
  'Auth QA 2',
  'QA2 chỉ nhìn thấy tên hồ sơ của chính mình'
);

select is(
  (select count(*)::integer from public.account_deletion_requests),
  1,
  'QA2 chỉ nhìn thấy một yêu cầu xóa của mình'
);

select is(
  (select count(*)::integer
   from public.account_deletion_requests
   where status = 'requested'),
  1,
  'QA2 nhìn thấy đúng trạng thái yêu cầu của mình'
);

reset role;

-- AUTH QA 3
select set_config(
  'request.jwt.claim.sub',
  (select id::text from auth.users
   where email = 'obsidian-auth-test-3-20261122@example.com'),
  true
);

select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub',
    (select id::text from auth.users
     where email = 'obsidian-auth-test-3-20261122@example.com'),
    'role',
    'authenticated'
  )::text,
  true
);

set local role authenticated;

select is(
  (select count(*)::integer from public.profiles),
  1,
  'QA3 chỉ nhìn thấy một hồ sơ'
);

select is(
  (select display_name from public.profiles),
  'Auth QA 3',
  'QA3 chỉ nhìn thấy tên hồ sơ của chính mình'
);

select is(
  (select count(*)::integer from public.account_deletion_requests),
  0,
  'QA3 không nhìn thấy yêu cầu của tài khoản khác'
);

select is(
  (select count(*)::integer
   from public.account_deletion_requests
   where status in ('requested', 'under_review', 'approved')),
  0,
  'QA3 không nhìn thấy yêu cầu đang mở của tài khoản khác'
);

reset role;

-- AUTH QA 1
select set_config(
  'request.jwt.claim.sub',
  (select id::text from auth.users
   where email = 'obsidian-auth-test-20261122@example.com'),
  true
);

select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub',
    (select id::text from auth.users
     where email = 'obsidian-auth-test-20261122@example.com'),
    'role',
    'authenticated'
  )::text,
  true
);

set local role authenticated;

select is(
  (select count(*)::integer from public.profiles),
  1,
  'QA1 chỉ nhìn thấy một hồ sơ'
);

select is(
  (select display_name from public.profiles),
  'Auth QA',
  'QA1 chỉ nhìn thấy tên hồ sơ của chính mình'
);

select is(
  (select count(*)::integer from public.account_deletion_requests),
  1,
  'QA1 chỉ nhìn thấy một yêu cầu xóa của mình'
);

select is(
  (select count(*)::integer
   from public.account_deletion_requests
   where status = 'requested'),
  1,
  'QA1 nhìn thấy đúng trạng thái yêu cầu của mình'
);

reset role;

select * from finish();

rollback;