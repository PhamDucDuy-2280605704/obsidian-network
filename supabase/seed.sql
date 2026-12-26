-- LOCAL-ONLY fixtures for isolated development/test databases; never load into Supabase Hosted.
-- All identities use reserved example.test addresses and a shared local-only password.
-- These credentials are public test fixtures and must never be used for real accounts:
-- platform-admin@example.test            / LocalOnly-ChangeMe-2026!
-- workspace-owner@example.test        / LocalOnly-ChangeMe-2026!
-- workspace-member@example.test             / LocalOnly-ChangeMe-2026!
-- workspace-viewer@example.test             / LocalOnly-ChangeMe-2026!

-- 1) Auth accounts. A Platform Admin is identified by membership in platform_admins;
-- ordinary users deliberately have no platform_admins row.
INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at, is_sso_user, is_anonymous
) VALUES
(
  '00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-000000000001',
  'authenticated', 'authenticated', 'platform-admin@example.test',
  extensions.crypt('LocalOnly-ChangeMe-2026!', extensions.gen_salt('bf')), pg_catalog.now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  '{"display_name":"Platform Admin"}'::jsonb, pg_catalog.now(), pg_catalog.now(), false, false
),
(
  '00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-000000000002',
  'authenticated', 'authenticated', 'workspace-owner@example.test',
  extensions.crypt('LocalOnly-ChangeMe-2026!', extensions.gen_salt('bf')), pg_catalog.now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  '{"display_name":"Workspace Owner"}'::jsonb, pg_catalog.now(), pg_catalog.now(), false, false
),
(
  '00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-000000000003',
  'authenticated', 'authenticated', 'workspace-member@example.test',
  extensions.crypt('LocalOnly-ChangeMe-2026!', extensions.gen_salt('bf')), pg_catalog.now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  '{"display_name":"Workspace Member"}'::jsonb, pg_catalog.now(), pg_catalog.now(), false, false
),
(
  '00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-000000000004',
  'authenticated', 'authenticated', 'workspace-viewer@example.test',
  extensions.crypt('LocalOnly-ChangeMe-2026!', extensions.gen_salt('bf')), pg_catalog.now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  '{"display_name":"Workspace Viewer"}'::jsonb, pg_catalog.now(), pg_catalog.now(), false, false
)
ON CONFLICT (id) DO UPDATE SET
  email = EXCLUDED.email,
  encrypted_password = EXCLUDED.encrypted_password,
  email_confirmed_at = EXCLUDED.email_confirmed_at,
  raw_app_meta_data = EXCLUDED.raw_app_meta_data,
  raw_user_meta_data = EXCLUDED.raw_user_meta_data,
  updated_at = pg_catalog.now();

INSERT INTO auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
SELECT
  u.id::text,
  u.id,
  pg_catalog.jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
  'email',
  pg_catalog.now(),
  pg_catalog.now()
FROM auth.users AS u
WHERE u.id IN (
  '10000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000003',
  '10000000-0000-4000-8000-000000000004'
)
ON CONFLICT (provider_id, provider) DO UPDATE SET
  user_id = EXCLUDED.user_id,
  identity_data = EXCLUDED.identity_data,
  updated_at = pg_catalog.now();

-- 2) Platform Admin grant (trusted seed operation).
INSERT INTO public.platform_admins (user_id, granted_by)
VALUES ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001')
ON CONFLICT (user_id) DO NOTHING;

-- 3) Workspace and membership samples.
INSERT INTO public.workspaces (id, name, slug, description, status, created_by)
VALUES
(
  '20000000-0000-4000-8000-000000000001',
  'Obsidian Studio', 'obsidian-studio',
  'Workspace mẫu để kiểm tra quản lý thành viên và phân quyền.',
  'active', '10000000-0000-4000-8000-000000000002'
),
(
  '20000000-0000-4000-8000-000000000002',
  'Product Lab', 'product-lab',
  'Không gian thử nghiệm sản phẩm và quy trình cộng tác.',
  'active', '10000000-0000-4000-8000-000000000003'
)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name, slug = EXCLUDED.slug, description = EXCLUDED.description,
  status = EXCLUDED.status;

INSERT INTO public.workspace_members (workspace_id, user_id, role)
VALUES
('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', 'owner'),
('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', 'member'),
('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000004', 'viewer'),
('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000003', 'owner'),
('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', 'member')
ON CONFLICT (workspace_id, user_id) DO UPDATE SET role = EXCLUDED.role;

-- 4) A representative Workspace audit event.
INSERT INTO public.workspace_audit_logs (
  id, workspace_id, actor_user_id, action, metadata, created_at
) VALUES (
  '30000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000002',
  'workspace_updated',
  '{"changed_fields":["description"]}'::jsonb,
  pg_catalog.now() - interval '1 hour'
)
ON CONFLICT (id) DO NOTHING;

-- 5) Sample personal/system notifications for the User Portal.
INSERT INTO public.system_notifications (id, title, content, target_user_id, is_system, created_by, created_at)
VALUES
(
  '40000000-0000-4000-8000-000000000001',
  'Chào mừng đến với OBSIDIAN NETWORK',
  'Tài khoản của bạn đã sẵn sàng. Hãy mở Workspace để bắt đầu cộng tác.',
  NULL, true, '10000000-0000-4000-8000-000000000001', pg_catalog.now() - interval '30 minutes'
),
(
  '40000000-0000-4000-8000-000000000002',
  'Workspace mới đã sẵn sàng',
  'Obsidian Studio đã được tạo và có thể mời thêm thành viên.',
  '10000000-0000-4000-8000-000000000002', true, '10000000-0000-4000-8000-000000000001', pg_catalog.now() - interval '10 minutes'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.system_settings (key, value)
VALUES
  ('site.name', '"OBSIDIAN NETWORK"'::jsonb),
  ('site.registration_enabled', 'true'::jsonb),
  ('notifications.system_broadcast_enabled', 'true'::jsonb)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

INSERT INTO public.platform_admin_action_logs (actor_admin_id, action, target_user_id, detail)
VALUES (
  '10000000-0000-4000-8000-000000000001',
  'seed_completed',
  NULL,
  '{"source":"supabase/seed.sql","environment":"local"}'::jsonb
);
