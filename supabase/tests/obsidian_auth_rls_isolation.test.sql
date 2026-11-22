begin;

select plan(12);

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