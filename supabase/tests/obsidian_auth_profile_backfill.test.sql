begin;

select plan(6);

-- Simulate accounts created before the profile trigger existed.
-- The trigger stays enabled: the test runner is not the owner of auth.users.

insert into auth.users (
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  created_at,
  updated_at,
  raw_user_meta_data
)
values
  (
    '90000000-0000-4000-8000-000000000001',
    'authenticated',
    'authenticated',
    'profile-backfill-meta-20261122@example.test',
    '', now(), now(), now(),
    '{"display_name":"  Legacy Profile  "}'::jsonb
  ),
  (
    '90000000-0000-4000-8000-000000000002',
    'authenticated',
    'authenticated',
    'profile-backfill-email-20261122@example.test',
    '', now(), now(), now(),
    '{}'::jsonb
  ),
  (
    '90000000-0000-4000-8000-000000000003',
    'authenticated',
    'authenticated',
    null,
    '', now(), now(), now(),
    '{}'::jsonb
  ),
  (
    '90000000-0000-4000-8000-000000000004',
    'authenticated',
    'authenticated',
    'profile-backfill-existing-20261122@example.test',
    '', now(), now(), now(),
    '{"display_name":"Metadata Must Not Replace"}'::jsonb
  );

-- Simulate legacy accounts by removing the profiles just created by the active Auth trigger.
-- This recreates the missing-profile state without changing ownership or trigger settings on auth.users.
delete from public.profiles
where id in (
  '90000000-0000-4000-8000-000000000001',
  '90000000-0000-4000-8000-000000000002',
  '90000000-0000-4000-8000-000000000003'
);

-- Preserve a user-chosen name to verify that the backfill does not overwrite it.
update public.profiles
set display_name = 'Keep Existing Name'
where id = '90000000-0000-4000-8000-000000000004';

-- Same backfill statement used by the migration.
insert into public.profiles (id, display_name)
select
  u.id,
  left(
    coalesce(
      nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''),
      nullif(btrim(split_part(coalesce(u.email, ''), '@', 1)), ''),
      'Thành viên'
    ),
    80
  )
from auth.users as u
on conflict (id) do nothing;

select is(
  (select display_name from public.profiles where id = '90000000-0000-4000-8000-000000000001'),
  'Legacy Profile',
  'Backfill trims and uses the Auth metadata display name'
);

select is(
  (select display_name from public.profiles where id = '90000000-0000-4000-8000-000000000002'),
  'profile-backfill-email-20261122',
  'Backfill falls back to the email local part'
);

select is(
  (select display_name from public.profiles where id = '90000000-0000-4000-8000-000000000003'),
  'Thành viên',
  'Backfill uses a safe default when metadata and email are missing'
);

select is(
  (select display_name from public.profiles where id = '90000000-0000-4000-8000-000000000004'),
  'Keep Existing Name',
  'Backfill never overwrites an existing profile'
);

select is(
  (
    select count(*)::integer
    from public.profiles
    where id in (
      '90000000-0000-4000-8000-000000000001',
      '90000000-0000-4000-8000-000000000002',
      '90000000-0000-4000-8000-000000000003',
      '90000000-0000-4000-8000-000000000004'
    )
  ),
  4,
  'Backfill creates one profile for each legacy Auth user ID'
);

select is(
  (
    select count(*)::integer
    from auth.users as u
    left join public.profiles as p on p.id = u.id
    where p.id is null
  ),
  0,
  'Backfill leaves no Auth user without a matching profile'
);

select * from finish();
rollback;