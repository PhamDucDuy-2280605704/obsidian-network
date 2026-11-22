-- OBSIDIAN MODULE 2 AUTH RLS TESTS START
begin;
select plan(12);

insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
values
  ('10000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'auth-rls-a@example.test', '', now(), now(), now()),
  ('10000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'auth-rls-b@example.test', '', now(), now(), now());

select is(
  (select count(*)::integer from public.profiles where id = '10000000-0000-4000-8000-000000000001'),
  1,
  'Auth trigger creates profile for user A'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}', true);

select is((select count(*)::integer from public.profiles), 1, 'User A can see only their own profile');
select lives_ok(
  $$update public.profiles set display_name = 'Owner A' where id = '10000000-0000-4000-8000-000000000001'$$,
  'User A can update their own display name'
);
select is(
  (select display_name from public.profiles where id = '10000000-0000-4000-8000-000000000001'),
  'Owner A',
  'User A sees their updated display name'
);
select lives_ok(
  'UPDATE public.profiles SET display_name = ''Cross account write'' WHERE id = ''10000000-0000-4000-8000-000000000002''',
  'User A cross-account update statement completes under RLS'
);

reset role;

select is(
  (select display_name from public.profiles where id = '10000000-0000-4000-8000-000000000002'),
  'auth-rls-b',
  'User A cannot update user B profile'
);

set local role authenticated;
select lives_ok(
  $$insert into public.account_deletion_requests (user_id) values ('10000000-0000-4000-8000-000000000001')$$,
  'User A can submit their own deletion request'
);
select is(
  (select count(*)::integer from public.account_deletion_requests),
  1,
  'User A can read only their own deletion request'
);
select throws_ok(
  $$insert into public.account_deletion_requests (user_id) values ('10000000-0000-4000-8000-000000000002')$$,
  '42501',
  null,
  'User A cannot create a deletion request for user B'
);
select is(
  (select count(*)::integer from public.account_deletion_requests where user_id = '10000000-0000-4000-8000-000000000002'),
  0,
  'User A cannot read user B deletion request'
);
select throws_ok(
  $$update public.account_deletion_requests set status = 'fulfilled' where user_id = '10000000-0000-4000-8000-000000000001'$$,
  '42501',
  null,
  'Authenticated user cannot fulfil their own deletion request'
);
select is(
  (select count(*)::integer from public.account_deletion_requests where status = 'requested'),
  1,
  'Deletion request remains requested and is not fulfilled on submission'
);

reset role;
select * from finish();
rollback;
-- OBSIDIAN MODULE 2 AUTH RLS TESTS END
