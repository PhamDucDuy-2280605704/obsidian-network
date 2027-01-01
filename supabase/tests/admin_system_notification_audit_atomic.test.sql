-- Supabase Local integration test. All fixture data is rolled back.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path TO extensions, public, auth;

SELECT no_plan();

-- Browser users must use the recipient-scoped mark_my_system_notification_read RPC.
SELECT ok(
  NOT pg_catalog.has_table_privilege('anon', 'public.system_notification_reads', 'INSERT')
  AND NOT pg_catalog.has_table_privilege('anon', 'public.system_notification_reads', 'UPDATE')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'public.system_notification_reads', 'INSERT')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'public.system_notification_reads', 'UPDATE'),
  'Browser roles cannot directly create or alter system notification read markers'
);


INSERT INTO auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
VALUES
  ('61000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'admin-notification-atomic@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
  ('61000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'notification-recipient@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
  ('61000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'notification-outsider@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now());
INSERT INTO public.platform_admins (user_id)
VALUES ('61000000-0000-4000-8000-000000000001');

-- The local seed contains a broadcast notification. Capture each user's
-- pre-test baseline so assertions measure only the rows created below.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '61000000-0000-4000-8000-000000000002', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"61000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SELECT pg_catalog.set_config('test.recipient_visible_before', (SELECT pg_catalog.count(*)::text FROM public.list_my_system_notifications(100)), true);
SELECT pg_catalog.set_config('test.recipient_unread_before', public.count_my_unread_system_notifications()::text, true);
RESET ROLE;

SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '61000000-0000-4000-8000-000000000003', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"61000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
SELECT pg_catalog.set_config('test.outsider_visible_before', (SELECT pg_catalog.count(*)::text FROM public.list_my_system_notifications(100)), true);
SELECT pg_catalog.set_config('test.outsider_unread_before', public.count_my_unread_system_notifications()::text, true);
RESET ROLE;

SELECT ok(
  NOT has_function_privilege('anon', 'public.admin_create_system_notification(uuid,text,text,uuid)', 'EXECUTE'),
  'anon cannot execute the notification create RPC'
);
SELECT ok(
  NOT has_function_privilege('authenticated', 'public.admin_create_system_notification(uuid,text,text,uuid)', 'EXECUTE'),
  'authenticated cannot execute the notification create RPC'
);
SELECT ok(
  NOT has_function_privilege('anon', 'public.admin_delete_system_notification(uuid,uuid)', 'EXECUTE'),
  'anon cannot execute the notification delete RPC'
);
SELECT ok(
  NOT has_function_privilege('authenticated', 'public.admin_delete_system_notification(uuid,uuid)', 'EXECUTE'),
  'authenticated cannot execute the notification delete RPC'
);

SET LOCAL ROLE service_role;
SELECT pg_catalog.set_config(
  'test.created_notification_id',
  public.admin_create_system_notification(
    '61000000-0000-4000-8000-000000000001'::uuid,
    'Direct notification test',
    'This test notification is visible only to its target.',
    '61000000-0000-4000-8000-000000000002'::uuid
  )::text,
  true
);
SELECT pg_catalog.set_config(
  'test.broadcast_notification_id',
  public.admin_create_system_notification(
    '61000000-0000-4000-8000-000000000001'::uuid,
    'Broadcast notification test',
    'This test notification is visible to all authenticated users.',
    NULL
  )::text,
  true
);

SELECT ok(
  EXISTS (
    SELECT 1 FROM public.system_notifications
    WHERE id = pg_catalog.current_setting('test.created_notification_id')::uuid
  ),
  'service_role creates a notification'
);
SELECT is(
  (SELECT pg_catalog.count(*)::integer
   FROM public.platform_admin_action_logs
   WHERE actor_admin_id = '61000000-0000-4000-8000-000000000001'
     AND action = 'system_notification_created'
     AND detail ->> 'notification_id' = pg_catalog.current_setting('test.created_notification_id')),
  1,
  'notification creation writes exactly one audit row'
);

RESET ROLE;

-- The intended recipient sees the direct notice and the broadcast.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '61000000-0000-4000-8000-000000000002', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"61000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SELECT is(
  (SELECT pg_catalog.count(*)::integer FROM public.list_my_system_notifications(100)),
  current_setting('test.recipient_visible_before')::integer + 2,
  'Direct recipient sees exactly one targeted notice plus the broadcast'
);
SELECT ok(
  EXISTS (SELECT 1 FROM public.list_my_system_notifications(100) WHERE id = pg_catalog.current_setting('test.created_notification_id')::uuid),
  'Direct recipient can see the targeted notification'
);
SELECT ok(
  EXISTS (SELECT 1 FROM public.list_my_system_notifications(100) WHERE id = pg_catalog.current_setting('test.broadcast_notification_id')::uuid),
  'Direct recipient can also see the broadcast notification'
);
SELECT is(public.count_my_unread_system_notifications(), current_setting('test.recipient_unread_before')::bigint + 2, 'Recipient unread count includes the two newly created notifications');
SELECT is(
  public.mark_my_system_notification_read(pg_catalog.current_setting('test.created_notification_id')::uuid),
  true,
  'Direct recipient can mark their targeted notification as read'
);
SELECT is(public.count_my_unread_system_notifications(), current_setting('test.recipient_unread_before')::bigint + 1, 'Marking the targeted notice read changes only its unread count');
RESET ROLE;

-- An unrelated user sees only the broadcast and cannot mark the direct notice read.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '61000000-0000-4000-8000-000000000003', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"61000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
SELECT is(
  (SELECT pg_catalog.count(*)::integer FROM public.list_my_system_notifications(100)),
  current_setting('test.outsider_visible_before')::integer + 1,
  'Unrelated user sees only the new broadcast in addition to their baseline'
);
SELECT ok(
  EXISTS (SELECT 1 FROM public.list_my_system_notifications(100) WHERE id = pg_catalog.current_setting('test.broadcast_notification_id')::uuid),
  'Unrelated user can see the broadcast notification'
);
SELECT ok(
  NOT EXISTS (SELECT 1 FROM public.list_my_system_notifications(100) WHERE id = pg_catalog.current_setting('test.created_notification_id')::uuid),
  'Unrelated user cannot see the targeted notification'
);
SELECT is(
  public.mark_my_system_notification_read(pg_catalog.current_setting('test.created_notification_id')::uuid),
  false,
  'Unrelated user cannot mark another user targeted notification as read'
);
SELECT is(public.count_my_unread_system_notifications(), current_setting('test.outsider_unread_before')::bigint + 1, 'Unrelated user unread count includes the new broadcast in addition to baseline');
RESET ROLE;

SET LOCAL ROLE service_role;

SELECT is(
  public.admin_delete_system_notification(
    pg_catalog.current_setting('test.created_notification_id')::uuid,
    '61000000-0000-4000-8000-000000000001'::uuid
  ),
  true,
  'service_role deletes the notification for a Platform Admin'
);
SELECT is(
  (SELECT pg_catalog.count(*)::integer
   FROM public.system_notifications
   WHERE id = pg_catalog.current_setting('test.created_notification_id')::uuid),
  0,
  'deleted notification is absent'
);
SELECT is(
  (SELECT pg_catalog.count(*)::integer
   FROM public.system_notification_reads
   WHERE notification_id = pg_catalog.current_setting('test.created_notification_id')::uuid),
  0,
  'read markers cascade when the notification is deleted'
);
SELECT is(
  (SELECT pg_catalog.count(*)::integer
   FROM public.platform_admin_action_logs
   WHERE actor_admin_id = '61000000-0000-4000-8000-000000000001'
     AND action = 'system_notification_deleted'
     AND detail ->> 'notification_id' = pg_catalog.current_setting('test.created_notification_id')),
  1,
  'notification deletion writes exactly one audit row'
);
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
