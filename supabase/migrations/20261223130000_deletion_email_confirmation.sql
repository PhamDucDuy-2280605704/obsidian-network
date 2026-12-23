-- Token xác nhận xóa tài khoản: chỉ server (service_role) được truy cập
create table public.account_deletion_confirmations (
  request_id uuid primary key references public.account_deletion_requests (id) on delete cascade,
  token_hash text unique,
  expires_at timestamptz,
  attempted_at timestamptz,
  sent_at timestamptz,
  confirmed_at timestamptz
);
alter table public.account_deletion_confirmations enable row level security;
revoke all on table public.account_deletion_confirmations from anon, authenticated;
grant select, insert, update on table public.account_deletion_confirmations to service_role;
grant select on table public.account_deletion_requests to service_role;
