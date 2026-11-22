begin;

select plan(3);

select set_config(
  'test.qa2_id',
  (select id::text
   from auth.users
   where email = 'obsidian-auth-test-2-20261122@example.com'),
  true
);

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

select throws_ok(
  'INSERT INTO public.account_deletion_requests (user_id)
   VALUES (current_setting(''test.qa2_id'')::uuid)',
  '23505',
  null,
  'Database từ chối yêu cầu đang mở trùng'
);

select is(
  (select count(*)::integer
   from public.account_deletion_requests),
  1,
  'QA2 vẫn chỉ có một yêu cầu'
);

select is(
  (select status
   from public.account_deletion_requests),
  'requested',
  'Trạng thái yêu cầu hiện tại không bị thay đổi'
);

reset role;

select * from finish();

rollback;