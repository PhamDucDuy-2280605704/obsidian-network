-- Backfill profiles for Auth users that existed before the profile trigger was installed.
-- Keep any profile that already exists; never overwrite a user's current display name.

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