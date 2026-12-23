-- KIỂM TRA CẤU HÌNH QUYỀN MODULE 6 TRÊN DATABASE THẬT (CHỈ ĐỌC)
--
-- Chỉ chạy các câu SELECT trên danh mục hệ thống (pg_catalog): KHÔNG thay đổi bất kỳ dữ liệu hay cấu hình nào,
-- nên an toàn khi chạy trong Supabase SQL Editor của project thật. Mỗi dòng kết quả phải có dat = true.
-- Dòng cuối "TỔNG" cho biết số khẳng định đạt trên tổng số.

with fns(sig) as (
  values
    ('public.current_user_is_platform_admin()'),
    ('public.admin_platform_overview()'),
    ('public.admin_list_workspaces(text,text,integer,integer)'),
    ('public.admin_open_workspace(uuid)'),
    ('public.admin_list_workspace_invitations(uuid)'),
    ('public.admin_list_audit_logs(uuid,integer,integer)'),
    ('public.admin_list_access_logs(integer,integer)')
),
write_tables(tbl) as (
  values
    ('public.workspaces'), ('public.workspace_members'), ('public.workspace_invitations'),
    ('public.workspace_audit_logs'), ('public.workspace_notification_events'), ('public.notifications'),
    ('public.notification_preferences'), ('public.profiles'), ('public.account_deletion_requests')
),
roles(role_name) as (values ('anon'), ('authenticated'), ('service_role')),
results as (
  select 'hàm admin: khách (anon) KHÔNG thực thi được ' || sig as kiem_tra,
         not has_function_privilege('anon', sig, 'execute') as dat
  from fns
  union all
  select 'hàm admin: người đăng nhập (authenticated) thực thi được ' || sig,
         has_function_privilege('authenticated', sig, 'execute')
  from fns
  union all
  select 'hàm admin: SECURITY DEFINER ' || sig,
         (select p.prosecdef from pg_proc p where p.oid = sig::regprocedure)
  from fns
  union all
  select 'hàm admin: search_path rỗng ' || sig,
         (select coalesce(array_to_string(p.proconfig, ',') like '%search_path=""%', false) from pg_proc p where p.oid = sig::regprocedure)
  from fns
  union all
  select 'bảng nhật ký truy cập: bật RLS',
         (select c.relrowsecurity from pg_class c where c.oid = 'public.platform_admin_access_logs'::regclass)
  union all
  select 'bảng nhật ký truy cập: ' || role_name || ' không có quyền nào',
         not (has_table_privilege(role_name, 'public.platform_admin_access_logs', 'select')
              or has_table_privilege(role_name, 'public.platform_admin_access_logs', 'insert')
              or has_table_privilege(role_name, 'public.platform_admin_access_logs', 'update')
              or has_table_privilege(role_name, 'public.platform_admin_access_logs', 'delete'))
  from roles
  union all
  select 'bảng platform_admins: ' || role_name || ' không có quyền nào',
         not (has_table_privilege(role_name, 'public.platform_admins', 'select')
              or has_table_privilege(role_name, 'public.platform_admins', 'insert')
              or has_table_privilege(role_name, 'public.platform_admins', 'update')
              or has_table_privilege(role_name, 'public.platform_admins', 'delete'))
  from roles
  where role_name in ('anon', 'authenticated')
  union all
  select 'bảng ' || tbl || ': anon và authenticated không có quyền ghi',
         not (has_table_privilege('anon', tbl, 'insert') or has_table_privilege('anon', tbl, 'update') or has_table_privilege('anon', tbl, 'delete')
              or has_table_privilege('authenticated', tbl, 'insert') or has_table_privilege('authenticated', tbl, 'update') or has_table_privilege('authenticated', tbl, 'delete'))
  from write_tables
  union all
  select 'mọi bảng trong schema public đều bật RLS',
         (select coalesce(bool_and(c.relrowsecurity), false)
          from pg_class c join pg_namespace n on n.oid = c.relnamespace
          where n.nspname = 'public' and c.relkind = 'r')
  union all
  select 'có đủ 2 trigger bảo vệ Platform Admin cuối cùng',
         (select count(*) = 2 from pg_trigger t
          where t.tgrelid = 'public.platform_admins'::regclass
            and t.tgname in ('platform_admins_keep_last_row', 'platform_admins_keep_any_row'))
  union all
  select 'có ít nhất 1 Platform Admin',
         (select count(*) >= 1 from public.platform_admins)
)
select kiem_tra, dat
from (
  select kiem_tra, dat from results
  union all
  select 'TỔNG: ' || count(*) filter (where dat) || '/' || count(*) || ' đạt', bool_and(dat) from results
) as final
order by (dat is not true) desc, (kiem_tra like 'TỔNG%') desc, kiem_tra;
