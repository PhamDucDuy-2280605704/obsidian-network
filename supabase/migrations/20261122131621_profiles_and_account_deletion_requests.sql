-- OBSIDIAN MODULE 2 AUTH MIGRATION START
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_display_name_length check (char_length(btrim(display_name)) between 1 and 80)
);

create or replace function public.handle_new_user_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  candidate_name text;
begin
  candidate_name := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), '');
  if candidate_name is null then
    candidate_name := nullif(btrim(split_part(coalesce(new.email, ''), '@', 1)), '');
  end if;
  if candidate_name is null then
    candidate_name := 'Thành viên';
  end if;

  insert into public.profiles (id, display_name)
  values (new.id, left(candidate_name, 80))
  on conflict (id) do nothing;

  return new;
end;
$$;

create or replace function public.set_profile_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.set_profile_updated_at() from public, anon, authenticated;
revoke all on function public.handle_new_user_profile() from public, anon, authenticated;
drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
after insert on auth.users
for each row execute function public.handle_new_user_profile();

alter table public.profiles enable row level security;
revoke all on table public.profiles from anon, authenticated;
grant select, update (display_name) on table public.profiles to authenticated;

create policy profiles_select_own
on public.profiles for select to authenticated
using ((select auth.uid()) = id);

create policy profiles_update_own
on public.profiles for update to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_profile_updated_at();

create table public.account_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  status text not null default 'requested'
    check (status in ('requested', 'under_review', 'approved', 'rejected', 'fulfilled')),
  requested_at timestamptz not null default now()
);

create unique index account_deletion_requests_one_open_per_user
on public.account_deletion_requests (user_id)
where user_id is not null and status in ('requested', 'under_review', 'approved');

alter table public.account_deletion_requests enable row level security;
revoke all on table public.account_deletion_requests from anon, authenticated;
grant select on table public.account_deletion_requests to authenticated;
grant insert (user_id) on table public.account_deletion_requests to authenticated;

create policy account_deletion_requests_select_own
on public.account_deletion_requests for select to authenticated
using ((select auth.uid()) = user_id);

create policy account_deletion_requests_insert_own
on public.account_deletion_requests for insert to authenticated
with check ((select auth.uid()) = user_id and status = 'requested');
-- OBSIDIAN MODULE 2 AUTH MIGRATION END