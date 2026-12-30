-- OBSIDIAN NETWORK MODULE 5 NOTIFICATIONS TESTS
BEGIN;
SELECT no_plan();

-- Supabase Local is seeded with sample Workspaces, memberships and audit rows.
-- Record the starting state and assert only the fixture's expected deltas.
SELECT pg_catalog.set_config('test.baseline_workspaces', (SELECT pg_catalog.count(*)::text FROM public.workspaces), true);
SELECT pg_catalog.set_config('test.baseline_memberships', (SELECT pg_catalog.count(*)::text FROM public.workspace_members), true);
SELECT pg_catalog.set_config('test.baseline_audit_logs', (SELECT pg_catalog.count(*)::text FROM public.workspace_audit_logs), true);
SELECT pg_catalog.set_config('test.baseline_notification_events', (SELECT pg_catalog.count(*)::text FROM public.workspace_notification_events), true);
INSERT INTO auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
VALUES
  ('51000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 't5-owner@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
  ('51000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 't5-invitee@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
  ('51000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 't5-member@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
  ('51000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 't5-outsider@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
  ('51000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 't5-platform-admin@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now());

-- Owner creates Workspace; creation by the actor does not notify the actor.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '51000000-0000-4000-8000-000000000001', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"51000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT pg_catalog.set_config('test.workspace_id', public.create_workspace('T5 Notification Workspace', 't5-notification-workspace', NULL)::text, true);
RESET ROLE;

INSERT INTO public.workspace_members (workspace_id, user_id, role)
VALUES
  (pg_catalog.current_setting('test.workspace_id')::uuid, '51000000-0000-4000-8000-000000000003', 'member');
SET CONSTRAINTS ALL IMMEDIATE;
SET CONSTRAINTS ALL DEFERRED;

-- Existing accounts receive invitation notifications only when their preference allows it.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '51000000-0000-4000-8000-000000000001', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"51000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT pg_catalog.set_config(
  'test.invitation_id',
  public.create_workspace_invitation(
    pg_catalog.current_setting('test.workspace_id')::uuid,
    't5-invitee@example.test', 'member', repeat('a', 64)
  )::text,
  true
);
RESET ROLE;

SELECT is(
  (SELECT pg_catalog.count(*)::integer FROM public.notifications AS n
   JOIN public.workspace_notification_events AS e ON e.id = n.event_id
   WHERE n.recipient_user_id = '51000000-0000-4000-8000-000000000002'
     AND e.event_type = 'invitation_received'),
  1,
  'A registered invitee receives an in-app invitation notification'
);
SELECT is(
  (SELECT pg_catalog.count(*)::integer FROM public.notifications AS n
   WHERE n.recipient_user_id = '51000000-0000-4000-8000-000000000001'),
  0,
  'The actor does not receive a notification for their own invitation action'
);

-- Accepting the invite notifies the inviter in the same transaction.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '51000000-0000-4000-8000-000000000002', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"51000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SELECT is(
  public.accept_workspace_invitation(repeat('a', 64)),
  pg_catalog.current_setting('test.workspace_id')::uuid,
  'The invited user accepts through the trusted invitation RPC'
);
RESET ROLE;
SELECT is(
  (SELECT pg_catalog.count(*)::integer FROM public.notifications AS n
   JOIN public.workspace_notification_events AS e ON e.id = n.event_id
   WHERE n.recipient_user_id = '51000000-0000-4000-8000-000000000001'
     AND e.event_type = 'invitation_accepted'),
  1,
  'The inviter receives an acceptance notification'
);

-- A user's ordinary notification preferences are personal. Security notices remain mandatory.
INSERT INTO public.notification_preferences (user_id, invitation_updates_enabled, workspace_activity_enabled)
VALUES ('51000000-0000-4000-8000-000000000003', false, false)
ON CONFLICT (user_id) DO UPDATE
SET invitation_updates_enabled = false, workspace_activity_enabled = false;

INSERT INTO public.workspace_members (workspace_id, user_id, role)
VALUES (pg_catalog.current_setting('test.workspace_id')::uuid, '51000000-0000-4000-8000-000000000003', 'member')
ON CONFLICT (workspace_id, user_id) DO NOTHING;
SET CONSTRAINTS ALL IMMEDIATE;
SET CONSTRAINTS ALL DEFERRED;

SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '51000000-0000-4000-8000-000000000001', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"51000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT lives_ok(
  pg_catalog.format(
    'SELECT public.change_workspace_member_role(%L::uuid, %L::uuid, %L)',
    pg_catalog.current_setting('test.workspace_id'),
    '51000000-0000-4000-8000-000000000003', 'viewer'
  ),
  'Owner can change the member role'
);
RESET ROLE;
SELECT is(
  (SELECT pg_catalog.count(*)::integer FROM public.notifications AS n
   JOIN public.workspace_notification_events AS e ON e.id = n.event_id
   WHERE n.recipient_user_id = '51000000-0000-4000-8000-000000000003'
     AND e.event_type = 'member_role_changed'),
  1,
  'Security and access-change notifications cannot be disabled by preferences'
);

-- User inbox is isolated; a guessed notification UUID cannot be used to mark another user's row.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '51000000-0000-4000-8000-000000000001', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"51000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT pg_catalog.set_config(
  'test.owner_notification_id',
  (SELECT n.id::text FROM public.notifications AS n
   WHERE n.recipient_user_id = '51000000-0000-4000-8000-000000000001'
   ORDER BY n.created_at DESC, n.id DESC LIMIT 1),
  true
);
RESET ROLE;

SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '51000000-0000-4000-8000-000000000002', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"51000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SELECT is(
  public.mark_notification_read(pg_catalog.current_setting('test.owner_notification_id')::uuid),
  false,
  'A user cannot mark another user notification as read'
);
SELECT is(
  (SELECT pg_catalog.count(*)::integer FROM public.notifications),
  1,
  'A normal member can select only their own inbox row'
);
SELECT is(
  public.count_my_unread_notifications(),
  1,
  'Unread count is scoped to the current user'
);
SELECT is(
  public.mark_notification_read((SELECT n.id FROM public.notifications AS n LIMIT 1)),
  true,
  'A user can mark their own notification as read'
);
SELECT is(public.count_my_unread_notifications(), 0, 'Mark-read updates the unread count');
RESET ROLE;

-- Platform Admin has read access to every Workspace's private content, not write authority
-- and not other users' inbox/read state/preferences.
INSERT INTO public.platform_admins (user_id)
VALUES ('51000000-0000-4000-8000-000000000005');

SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '51000000-0000-4000-8000-000000000005', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"51000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
SELECT is((SELECT pg_catalog.count(*)::integer FROM public.workspaces), current_setting('test.baseline_workspaces')::integer + 1, 'Platform Admin can read Workspace rows without membership');
SELECT is((SELECT pg_catalog.count(*)::integer FROM public.workspace_members), current_setting('test.baseline_memberships')::integer + 3, 'Platform Admin can read Workspace membership rows without membership');
SELECT is((SELECT pg_catalog.count(*)::integer FROM public.workspace_audit_logs), current_setting('test.baseline_audit_logs')::integer + 4, 'Platform Admin can read Workspace audit content');
SELECT is((SELECT pg_catalog.count(*)::integer FROM public.workspace_notification_events), current_setting('test.baseline_notification_events')::integer + 3, 'Platform Admin can read Workspace notification event content');
SELECT is((SELECT pg_catalog.count(*)::integer FROM public.notifications), 0, 'Platform Admin cannot read other users inbox rows');
SELECT is((SELECT pg_catalog.count(*)::integer FROM public.notification_preferences), 1, 'Platform Admin cannot read other users notification preferences');
SELECT ok(
  NOT pg_catalog.has_table_privilege('authenticated', 'public.platform_admins', 'INSERT,UPDATE,DELETE'),
  'Authenticated users cannot grant or revoke Platform Admin'
);
RESET ROLE;

-- An ordinary outsider remains isolated from Workspace content and event records.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '51000000-0000-4000-8000-000000000004', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"51000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
SELECT is((SELECT pg_catalog.count(*)::integer FROM public.workspaces), 0, 'Non-member cannot read Workspace rows');
SELECT is((SELECT pg_catalog.count(*)::integer FROM public.workspace_notification_events), 0, 'Non-admin cannot read Workspace event content directly');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
