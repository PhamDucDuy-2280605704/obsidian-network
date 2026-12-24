-- Supabase Local integration test. All fixture data is rolled back.
BEGIN;
SELECT no_plan();

INSERT INTO auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
VALUES (
  '61000000-0000-4000-8000-000000000001',
  'authenticated', 'authenticated', 'admin-notification-atomic@example.test', '',
  pg_catalog.now(), pg_catalog.now(), pg_catalog.now()
);
INSERT INTO public.platform_admins (user_id)
VALUES ('61000000-0000-4000-8000-000000000001');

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
    'Atomic notification test',
    'This test notification must be rolled back.',
    '61000000-0000-4000-8000-000000000001'::uuid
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

INSERT INTO public.system_notification_reads (notification_id, user_id)
VALUES (
  pg_catalog.current_setting('test.created_notification_id')::uuid,
  '61000000-0000-4000-8000-000000000001'
);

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
