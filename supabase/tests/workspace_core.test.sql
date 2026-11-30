-- OBSIDIAN NETWORK MODULE 4A WORKSPACE CORE TESTS
BEGIN;
SELECT no_plan();

INSERT INTO auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
VALUES
  ('41000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'm4a-owner-a@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
  ('41000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'm4a-member-a2@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
  ('41000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'm4a-member-a@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
  ('41000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'm4a-viewer-a@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
  ('41000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'm4a-owner-b@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
  ('41000000-0000-4000-8000-000000000006', 'authenticated', 'authenticated', 'm4a-outsider@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
  ('41000000-0000-4000-8000-000000000007', 'authenticated', 'authenticated', 'm4a-unverified@example.test', '', NULL, pg_catalog.now(), pg_catalog.now());

-- Unverified Auth users must not create Workspaces.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '41000000-0000-4000-8000-000000000007', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"41000000-0000-4000-8000-000000000007","role":"authenticated"}', true);
SELECT throws_ok(
  $$SELECT public.create_workspace('Unverified Workspace', 'unverified-workspace', NULL)$$,
  '42501', NULL,
  'Unverified user cannot create a Workspace'
);
RESET ROLE;

-- Workspace A is created through the same authenticated RPC used by the app.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '41000000-0000-4000-8000-000000000001', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"41000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT pg_catalog.set_config('test.workspace_a', public.create_workspace('  Workspace A  ', ' Workspace-A ', '  Workspace A description  ')::text, true);
RESET ROLE;

-- Workspace B has a different owner and must remain isolated from A.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '41000000-0000-4000-8000-000000000005', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"41000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
SELECT pg_catalog.set_config('test.workspace_b', public.create_workspace('Workspace B', 'workspace-b', NULL)::text, true);
RESET ROLE;

-- Test fixtures: Member and Viewer; the member also belongs to B.
INSERT INTO public.workspace_members (workspace_id, user_id, role)
VALUES
  (pg_catalog.current_setting('test.workspace_a')::uuid, '41000000-0000-4000-8000-000000000002', 'member'),
  (pg_catalog.current_setting('test.workspace_a')::uuid, '41000000-0000-4000-8000-000000000003', 'member'),
  (pg_catalog.current_setting('test.workspace_a')::uuid, '41000000-0000-4000-8000-000000000004', 'viewer'),
  (pg_catalog.current_setting('test.workspace_b')::uuid, '41000000-0000-4000-8000-000000000003', 'viewer');
SET CONSTRAINTS ALL IMMEDIATE;
SET CONSTRAINTS ALL DEFERRED;

SELECT ok(
  NOT pg_catalog.has_table_privilege('anon', 'public.workspaces', 'SELECT'),
  'anon has no direct SELECT on workspaces'
);
SELECT ok(
  NOT pg_catalog.has_table_privilege('authenticated', 'public.workspaces', 'INSERT,UPDATE,DELETE'),
  'authenticated has no direct workspace mutation privileges'
);
SELECT ok(
  NOT pg_catalog.has_table_privilege('authenticated', 'public.workspace_members', 'INSERT,UPDATE,DELETE'),
  'authenticated has no direct membership mutation privileges'
);
SELECT ok(
  pg_catalog.has_table_privilege('authenticated', 'public.workspace_audit_logs', 'SELECT')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'public.workspace_audit_logs', 'INSERT')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'public.workspace_audit_logs', 'UPDATE')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'public.workspace_audit_logs', 'DELETE')
  AND (SELECT c.relrowsecurity FROM pg_catalog.pg_class AS c
       WHERE c.oid = 'public.workspace_audit_logs'::pg_catalog.regclass),
  'authenticated has SELECT only behind RLS; direct audit mutations remain denied'
);
SELECT ok(
  NOT pg_catalog.has_table_privilege('service_role', 'public.workspaces', 'SELECT')
  AND NOT pg_catalog.has_table_privilege('service_role', 'public.workspaces', 'INSERT')
  AND NOT pg_catalog.has_table_privilege('service_role', 'public.workspaces', 'UPDATE')
  AND NOT pg_catalog.has_table_privilege('service_role', 'public.workspaces', 'DELETE')
  AND NOT pg_catalog.has_table_privilege('service_role', 'public.workspaces', 'TRUNCATE')
  AND NOT pg_catalog.has_table_privilege('service_role', 'public.workspaces', 'REFERENCES')
  AND NOT pg_catalog.has_table_privilege('service_role', 'public.workspaces', 'TRIGGER')
  AND NOT pg_catalog.has_table_privilege('service_role', 'public.workspaces', 'MAINTAIN'),
  'service_role has no direct access to workspaces'
);
SELECT ok(
  NOT pg_catalog.has_table_privilege('service_role', 'public.workspace_members', 'SELECT')
  AND NOT pg_catalog.has_table_privilege('service_role', 'public.workspace_members', 'INSERT')
  AND NOT pg_catalog.has_table_privilege('service_role', 'public.workspace_members', 'UPDATE')
  AND NOT pg_catalog.has_table_privilege('service_role', 'public.workspace_members', 'DELETE')
  AND NOT pg_catalog.has_table_privilege('service_role', 'public.workspace_members', 'TRUNCATE')
  AND NOT pg_catalog.has_table_privilege('service_role', 'public.workspace_members', 'REFERENCES')
  AND NOT pg_catalog.has_table_privilege('service_role', 'public.workspace_members', 'TRIGGER')
  AND NOT pg_catalog.has_table_privilege('service_role', 'public.workspace_members', 'MAINTAIN'),
  'service_role has no direct access to workspace_members'
);
SELECT ok(
  NOT pg_catalog.has_table_privilege('service_role', 'public.workspace_audit_logs', 'SELECT')
  AND NOT pg_catalog.has_table_privilege('service_role', 'public.workspace_audit_logs', 'INSERT')
  AND NOT pg_catalog.has_table_privilege('service_role', 'public.workspace_audit_logs', 'UPDATE')
  AND NOT pg_catalog.has_table_privilege('service_role', 'public.workspace_audit_logs', 'DELETE')
  AND NOT pg_catalog.has_table_privilege('service_role', 'public.workspace_audit_logs', 'TRUNCATE')
  AND NOT pg_catalog.has_table_privilege('service_role', 'public.workspace_audit_logs', 'REFERENCES')
  AND NOT pg_catalog.has_table_privilege('service_role', 'public.workspace_audit_logs', 'TRIGGER')
  AND NOT pg_catalog.has_table_privilege('service_role', 'public.workspace_audit_logs', 'MAINTAIN'),
  'service_role has no direct access to workspace_audit_logs'
);
SELECT ok(
  NOT pg_catalog.has_function_privilege('service_role', 'public.create_workspace(text,text,text)', 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('service_role', 'public.transfer_workspace_owner(uuid,uuid)', 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('service_role', 'public.archive_workspace(uuid)', 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('service_role', 'public.restore_workspace(uuid)', 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('service_role', 'public.list_workspace_members(uuid)', 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('service_role', 'public.update_workspace_details(uuid,text,text)', 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('service_role', 'public.change_workspace_slug(uuid,text)', 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('service_role', 'public.change_workspace_member_role(uuid,uuid,text)', 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('service_role', 'public.remove_workspace_member(uuid,uuid)', 'EXECUTE'),
  'service_role cannot execute user-facing Workspace RPCs'
);
SELECT throws_ok(
  pg_catalog.format(
    'INSERT INTO public.workspace_audit_logs (workspace_id, actor_user_id, action, metadata) VALUES (%L::uuid, %L::uuid, %L, %L::jsonb)',
    pg_catalog.current_setting('test.workspace_a'),
    '41000000-0000-4000-8000-000000000001',
    'workspace_created',
    '{"slug":"safe-slug","email":"must-not-be-stored@example.test"}'
  ),
  '23514', NULL,
  'Audit metadata rejects keys outside the action allowlist'
);

-- User A sees A and its membership rows, but not B.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '41000000-0000-4000-8000-000000000001', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"41000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT is((SELECT pg_catalog.count(*)::integer FROM public.workspaces), 1, 'Owner A sees only Workspace A');
SELECT is((SELECT pg_catalog.count(*)::integer FROM public.workspace_audit_logs), 0, 'A regular Workspace Owner cannot read audit logs reserved for Platform Admin');
SELECT is((SELECT pg_catalog.count(*)::integer FROM public.workspace_members), 4, 'Owner A sees all memberships in Workspace A');
SELECT is((SELECT pg_catalog.count(*)::integer FROM public.list_workspace_members(pg_catalog.current_setting('test.workspace_a')::uuid)), 4, 'Member projection returns only Workspace A members');
SELECT is((SELECT pg_catalog.count(*)::integer FROM public.workspaces WHERE id = pg_catalog.current_setting('test.workspace_b')::uuid), 0, 'Owner A cannot read Workspace B by UUID');
SELECT is((SELECT pg_catalog.count(*)::integer FROM public.workspace_members WHERE workspace_id = pg_catalog.current_setting('test.workspace_b')::uuid), 0, 'Owner A cannot read Workspace B membership rows');
RESET ROLE;

-- An unrelated authenticated user cannot use the member-list RPC to probe a Workspace.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '41000000-0000-4000-8000-000000000006', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"41000000-0000-4000-8000-000000000006","role":"authenticated"}', true);
SELECT throws_ok(
  pg_catalog.format('SELECT * FROM public.list_workspace_members(%L::uuid)', pg_catalog.current_setting('test.workspace_a')),
  '42501', NULL,
  'Non-member cannot enumerate Workspace A members'
);
SELECT throws_ok(
  pg_catalog.format('SELECT public.update_workspace_details(%L::uuid, %L, NULL)', pg_catalog.current_setting('test.workspace_a'), 'Intruder'),
  '42501', NULL,
  'Non-member cannot update Workspace details'
);
SELECT throws_ok(
  pg_catalog.format('SELECT public.change_workspace_slug(%L::uuid, %L)', pg_catalog.current_setting('test.workspace_a'), 'intruder-slug'),
  '42501', NULL,
  'Non-member cannot change Workspace slug'
);
SELECT throws_ok(
  pg_catalog.format('SELECT public.change_workspace_member_role(%L::uuid, %L::uuid, %L)', pg_catalog.current_setting('test.workspace_a'), '41000000-0000-4000-8000-000000000004', 'member'),
  '42501', NULL,
  'Non-member cannot change a member role'
);
SELECT throws_ok(
  pg_catalog.format('SELECT public.remove_workspace_member(%L::uuid, %L::uuid)', pg_catalog.current_setting('test.workspace_a'), '41000000-0000-4000-8000-000000000004'),
  '42501', NULL,
  'Non-member cannot remove a member'
);
SELECT throws_ok(
  pg_catalog.format('SELECT public.transfer_workspace_owner(%L::uuid, %L::uuid)', pg_catalog.current_setting('test.workspace_a'), '41000000-0000-4000-8000-000000000004'),
  '42501', NULL,
  'Non-member cannot transfer ownership'
);
SELECT throws_ok(
  pg_catalog.format('SELECT public.archive_workspace(%L::uuid)', pg_catalog.current_setting('test.workspace_a')),
  '42501', NULL,
  'Non-member cannot archive Workspace'
);
SELECT throws_ok(
  pg_catalog.format('SELECT public.restore_workspace(%L::uuid)', pg_catalog.current_setting('test.workspace_a')),
  '42501', NULL,
  'Non-member cannot restore Workspace'
);
RESET ROLE;

-- Member has no privileged Workspace actions.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '41000000-0000-4000-8000-000000000002', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"41000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SELECT throws_ok(
  pg_catalog.format('SELECT public.update_workspace_details(%L::uuid, %L, %L)', pg_catalog.current_setting('test.workspace_a'), 'Workspace A updated', 'Updated description'),
  '42501', NULL,
  'Member cannot update workspace name or description'
);
SELECT throws_ok(
  pg_catalog.format('SELECT public.change_workspace_member_role(%L::uuid, %L::uuid, %L)', pg_catalog.current_setting('test.workspace_a'), '41000000-0000-4000-8000-000000000003', 'viewer'),
  '42501', NULL,
  'Member cannot change another member role'
);
SELECT throws_ok(
  pg_catalog.format('SELECT public.change_workspace_member_role(%L::uuid, %L::uuid, %L)', pg_catalog.current_setting('test.workspace_a'), '41000000-0000-4000-8000-000000000003', 'owner'),
  '42501', NULL,
  'Member cannot assign the Owner role'
);
SELECT throws_ok(
  pg_catalog.format('SELECT public.remove_workspace_member(%L::uuid, %L::uuid)', pg_catalog.current_setting('test.workspace_a'), '41000000-0000-4000-8000-000000000003'),
  '42501', NULL,
  'Member cannot remove a member'
);
SELECT throws_ok(
  pg_catalog.format('SELECT public.change_workspace_slug(%L::uuid, %L)', pg_catalog.current_setting('test.workspace_a'), 'member-change'),
  '42501', NULL,
  'Member cannot change the Workspace slug'
);
RESET ROLE;

-- Member and Viewer can read but cannot mutate Workspace state.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '41000000-0000-4000-8000-000000000003', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"41000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
SELECT is((SELECT pg_catalog.count(*)::integer FROM public.workspaces), 2, 'Member can read both Workspaces where they have membership');
SELECT throws_ok(
  pg_catalog.format('SELECT public.update_workspace_details(%L::uuid, %L, NULL)', pg_catalog.current_setting('test.workspace_a'), 'Member forbidden'),
  '42501', NULL,
  'Member cannot update Workspace details'
);
SELECT throws_ok(
  pg_catalog.format('SELECT public.change_workspace_member_role(%L::uuid, %L::uuid, %L)', pg_catalog.current_setting('test.workspace_a'), '41000000-0000-4000-8000-000000000004', 'member'),
  '42501', NULL,
  'Member cannot change another member role'
);
RESET ROLE;

-- Owner A normalizes slug, restores Member role, removes only the A membership, then transfers ownership.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '41000000-0000-4000-8000-000000000001', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"41000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT lives_ok(
  pg_catalog.format('SELECT public.change_workspace_slug(%L::uuid, %L)', pg_catalog.current_setting('test.workspace_a'), ' Workspace-A-Renamed '),
  'Owner can change slug'
);
SELECT lives_ok(
  pg_catalog.format('SELECT public.update_workspace_details(%L::uuid, %L, %L)', pg_catalog.current_setting('test.workspace_a'), 'Workspace A updated', 'Updated description'),
  'Owner can update Workspace name and description'
);
SELECT lives_ok(
  pg_catalog.format('SELECT public.change_workspace_member_role(%L::uuid, %L::uuid, %L)', pg_catalog.current_setting('test.workspace_a'), '41000000-0000-4000-8000-000000000003', 'member'),
  'Owner can restore a non-owner role'
);
SELECT throws_ok(
  pg_catalog.format('SELECT public.change_workspace_member_role(%L::uuid, %L::uuid, %L)', pg_catalog.current_setting('test.workspace_a'), '41000000-0000-4000-8000-000000000001', 'member'),
  '42501', NULL,
  'Owner cannot demote themselves through role mutation'
);
SELECT lives_ok(
  pg_catalog.format('SELECT public.remove_workspace_member(%L::uuid, %L::uuid)', pg_catalog.current_setting('test.workspace_a'), '41000000-0000-4000-8000-000000000003'),
  'Owner can remove a member from their Workspace'
);
SELECT lives_ok(
  pg_catalog.format('SELECT public.transfer_workspace_owner(%L::uuid, %L::uuid)', pg_catalog.current_setting('test.workspace_a'), '41000000-0000-4000-8000-000000000002'),
  'Owner can atomically transfer ownership to another member'
);
RESET ROLE;

SELECT is(
  (SELECT role FROM public.workspace_members WHERE workspace_id = pg_catalog.current_setting('test.workspace_a')::uuid AND user_id = '41000000-0000-4000-8000-000000000002'),
  'owner',
  'New owner has the owner role after transfer'
);
SELECT is(
  (SELECT role FROM public.workspace_members WHERE workspace_id = pg_catalog.current_setting('test.workspace_a')::uuid AND user_id = '41000000-0000-4000-8000-000000000001'),
  'member',
  'Former owner becomes Member after transfer'
);
SELECT is(
  (SELECT pg_catalog.count(*)::integer FROM public.workspace_members WHERE workspace_id = pg_catalog.current_setting('test.workspace_a')::uuid AND role = 'owner'),
  1,
  'Workspace A has exactly one owner after transfer'
);
SELECT is(
  (SELECT pg_catalog.count(*)::integer FROM public.workspace_members WHERE workspace_id = pg_catalog.current_setting('test.workspace_b')::uuid AND user_id = '41000000-0000-4000-8000-000000000003'),
  1,
  'Removing the member from A preserves their membership in B'
);
SELECT is(
  (SELECT pg_catalog.count(*)::integer FROM public.profiles WHERE id = '41000000-0000-4000-8000-000000000003'),
  1,
  'Removing a membership does not delete the Auth profile'
);
SELECT is(
  (SELECT slug FROM public.workspaces WHERE id = pg_catalog.current_setting('test.workspace_a')::uuid),
  'workspace-a-renamed',
  'Slug is trimmed and normalized to lowercase ASCII'
);

-- Former owner is now Member and cannot archive. New owner can archive and restore.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '41000000-0000-4000-8000-000000000001', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"41000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT throws_ok(
  pg_catalog.format('SELECT public.archive_workspace(%L::uuid)', pg_catalog.current_setting('test.workspace_a')),
  '42501', NULL,
  'Former owner cannot archive after transfer'
);
RESET ROLE;

SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '41000000-0000-4000-8000-000000000002', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"41000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SELECT lives_ok(
  pg_catalog.format('SELECT public.archive_workspace(%L::uuid)', pg_catalog.current_setting('test.workspace_a')),
  'Current owner can archive Workspace A'
);
SELECT is((SELECT status FROM public.workspaces WHERE id = pg_catalog.current_setting('test.workspace_a')::uuid), 'archived', 'Archive state is persisted');
SELECT throws_ok(
  pg_catalog.format('SELECT public.update_workspace_details(%L::uuid, %L, NULL)', pg_catalog.current_setting('test.workspace_a'), 'Blocked while archived'),
  '55000', NULL,
  'Archived Workspace rejects ordinary writes'
);
RESET ROLE;

-- A non-member must not learn whether another Workspace is archived.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '41000000-0000-4000-8000-000000000005', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"41000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
SELECT throws_ok(
  pg_catalog.format('SELECT public.change_workspace_member_role(%L::uuid, %L::uuid, %L)', pg_catalog.current_setting('test.workspace_a'), '41000000-0000-4000-8000-000000000004', 'member'),
  '42501', NULL,
  'Non-member cannot infer archived state through role mutation'
);
SELECT throws_ok(
  pg_catalog.format('SELECT public.remove_workspace_member(%L::uuid, %L::uuid)', pg_catalog.current_setting('test.workspace_a'), '41000000-0000-4000-8000-000000000004'),
  '42501', NULL,
  'Non-member cannot infer archived state through member removal'
);
SELECT throws_ok(
  pg_catalog.format('SELECT public.transfer_workspace_owner(%L::uuid, %L::uuid)', pg_catalog.current_setting('test.workspace_a'), '41000000-0000-4000-8000-000000000004'),
  '42501', NULL,
  'Non-member cannot infer archived state through ownership transfer'
);
RESET ROLE;

SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '41000000-0000-4000-8000-000000000002', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"41000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SELECT lives_ok(
  pg_catalog.format('SELECT public.restore_workspace(%L::uuid)', pg_catalog.current_setting('test.workspace_a')),
  'Current owner can restore Workspace A'
);
SELECT is((SELECT status FROM public.workspaces WHERE id = pg_catalog.current_setting('test.workspace_a')::uuid), 'active', 'Restore returns Workspace to active');
RESET ROLE;

-- B cannot see or mutate A even when it knows A's UUID.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '41000000-0000-4000-8000-000000000005', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"41000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
SELECT is((SELECT pg_catalog.count(*)::integer FROM public.workspaces), 1, 'Owner B sees only Workspace B');
SELECT is((SELECT pg_catalog.count(*)::integer FROM public.workspace_members WHERE workspace_id = pg_catalog.current_setting('test.workspace_a')::uuid), 0, 'Owner B cannot see Workspace A memberships');
SELECT throws_ok(
  pg_catalog.format('SELECT public.change_workspace_slug(%L::uuid, %L)', pg_catalog.current_setting('test.workspace_a'), 'cross-tenant-write'),
  '42501', NULL,
  'Owner B cannot mutate Workspace A'
);
RESET ROLE;

-- The unique index blocks a second owner immediately.
SELECT throws_ok(
  pg_catalog.format(
    'INSERT INTO public.workspace_members (workspace_id, user_id, role) VALUES (%L::uuid, %L::uuid, %L)',
    pg_catalog.current_setting('test.workspace_a'),
    '41000000-0000-4000-8000-000000000006',
    'owner'
  ),
  '23505', NULL,
  'Partial unique index prevents a second owner'
);

-- Membership FK must prevent deleting an Auth account that still belongs to a Workspace.
SELECT throws_ok(
  $$DELETE FROM auth.users WHERE id = '41000000-0000-4000-8000-000000000001'$$,
  '23503', NULL,
  'Auth user cannot be deleted while Workspace membership still exists'
);

-- The deferred constraint trigger blocks a Workspace that reaches commit without an owner.
INSERT INTO public.workspaces (id, name, slug, created_by)
VALUES ('41000000-0000-4000-8000-000000000099', 'No Owner Workspace', 'no-owner-workspace', '41000000-0000-4000-8000-000000000006');
SELECT throws_ok(
  'SET CONSTRAINTS workspaces_owner_invariant IMMEDIATE',
  '23514', NULL,
  'Deferred trigger rejects a Workspace with no owner'
);
SET CONSTRAINTS ALL DEFERRED;
DELETE FROM public.workspaces WHERE id = '41000000-0000-4000-8000-000000000099';

-- Force an audit failure and verify the Workspace mutation rolls back with it.
SELECT pg_catalog.set_config(
  'test.audit_count_before_failure',
  (SELECT pg_catalog.count(*)::text FROM public.workspace_audit_logs WHERE workspace_id = pg_catalog.current_setting('test.workspace_a')::uuid),
  true
);
CREATE OR REPLACE FUNCTION public.test_reject_workspace_audit_insert()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  RAISE EXCEPTION 'intentional audit failure test' USING ERRCODE = 'P0001';
END;
$function$;
CREATE TRIGGER test_reject_workspace_audit_insert
BEFORE INSERT ON public.workspace_audit_logs
FOR EACH ROW
EXECUTE FUNCTION public.test_reject_workspace_audit_insert();
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '41000000-0000-4000-8000-000000000002', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"41000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SELECT throws_ok(
  pg_catalog.format('SELECT public.update_workspace_details(%L::uuid, %L, NULL)', pg_catalog.current_setting('test.workspace_a'), 'Should Roll Back'),
  'P0001', NULL,
  'Workspace mutation fails when its audit insert fails'
);
RESET ROLE;
DROP TRIGGER test_reject_workspace_audit_insert ON public.workspace_audit_logs;
DROP FUNCTION public.test_reject_workspace_audit_insert();
SELECT is(
  (SELECT name FROM public.workspaces WHERE id = pg_catalog.current_setting('test.workspace_a')::uuid),
  'Workspace A updated',
  'Workspace details roll back when audit insertion fails'
);
SELECT is(
  (SELECT pg_catalog.count(*)::integer FROM public.workspace_audit_logs WHERE workspace_id = pg_catalog.current_setting('test.workspace_a')::uuid),
  pg_catalog.current_setting('test.audit_count_before_failure')::integer,
  'Audit count is unchanged when an audit write fails'
);

-- Verify audit trail is created atomically by the core RPCs.
SELECT ok(
  (SELECT pg_catalog.count(*) >= 6 FROM public.workspace_audit_logs WHERE workspace_id = pg_catalog.current_setting('test.workspace_a')::uuid),
  'Core Workspace mutations write audit events'
);
SELECT is(
  (SELECT pg_catalog.count(*)::integer FROM public.workspace_audit_logs WHERE workspace_id = pg_catalog.current_setting('test.workspace_a')::uuid AND action = 'workspace_created'),
  1,
  'Workspace creation writes exactly one creation audit event'
);

SELECT * FROM finish();
ROLLBACK;
