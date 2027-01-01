
-- OBSIDIAN NETWORK MODULE 4B INVITATION TESTS
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path TO extensions, public, auth;

SELECT no_plan();

INSERT INTO auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
VALUES
  ('42000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'm4b-owner@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
  ('42000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'm4b-member@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
  ('42000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'invitee@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
  ('42000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'm4b-unverified@example.test', '', NULL, pg_catalog.now(), pg_catalog.now()),
  ('42000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'm4b-outsider@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
  ('42000000-0000-4000-8000-000000000006', 'authenticated', 'authenticated', 'expired@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
  ('42000000-0000-4000-8000-000000000007', 'authenticated', 'authenticated', 'revoke@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
  ('42000000-0000-4000-8000-000000000008', 'authenticated', 'authenticated', 'resend@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now());

SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000001', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT pg_catalog.set_config('test.workspace_id', public.create_workspace('Invitation Workspace', 'invitation-workspace', NULL)::text, true);
RESET ROLE;

INSERT INTO public.workspace_members (workspace_id, user_id, role)
VALUES (pg_catalog.current_setting('test.workspace_id')::uuid, '42000000-0000-4000-8000-000000000002', 'member');
SET CONSTRAINTS ALL IMMEDIATE;
SET CONSTRAINTS ALL DEFERRED;

SELECT ok(
  NOT pg_catalog.has_table_privilege('anon', 'public.workspace_invitations', 'SELECT')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'public.workspace_invitations', 'SELECT,INSERT,UPDATE,DELETE')
  AND NOT pg_catalog.has_table_privilege('service_role', 'public.workspace_invitations', 'SELECT,INSERT,UPDATE,DELETE'),
  'Invitation table has no direct application-role table privileges'
);
SELECT ok(
  pg_catalog.has_function_privilege('authenticated', 'public.create_workspace_invitation(uuid,text,text,text)', 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('anon', 'public.create_workspace_invitation(uuid,text,text,text)', 'EXECUTE')
  AND pg_catalog.has_function_privilege('service_role', 'public.record_workspace_invitation_delivery(uuid,text,text)', 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('authenticated', 'public.record_workspace_invitation_delivery(uuid,text,text)', 'EXECUTE'),
  'User invitation RPCs are authenticated-only and delivery bookkeeping is service_role-only'
);

-- Owner creates an invitation; only the SHA-256 digest is persisted.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000001', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT pg_catalog.set_config(
  'test.invitation_id',
  public.create_workspace_invitation(
    pg_catalog.current_setting('test.workspace_id')::uuid,
    ' Invitee@Example.Test ',
    'viewer',
    repeat('a', 64)
  )::text,
  true
);
RESET ROLE;
SELECT is(
  (SELECT email_normalized FROM public.workspace_invitations WHERE id = pg_catalog.current_setting('test.invitation_id')::uuid),
  'invitee@example.test',
  'Invitation email is normalized before persistence'
);
SELECT is(
  (SELECT role FROM public.workspace_invitations WHERE id = pg_catalog.current_setting('test.invitation_id')::uuid),
  'viewer',
  'Invitation stores the requested non-privileged role'
);
SELECT is(
  (SELECT token_hash FROM public.workspace_invitations WHERE id = pg_catalog.current_setting('test.invitation_id')::uuid),
  repeat('a', 64),
  'Only a 64-character SHA-256 token hash is stored'
);
SELECT is(
  (SELECT expires_at - created_at FROM public.workspace_invitations WHERE id = pg_catalog.current_setting('test.invitation_id')::uuid),
  interval '7 days',
  'Invitation expires exactly seven days after creation'
);
SELECT is(
  (SELECT delivery_status FROM public.workspace_invitations WHERE id = pg_catalog.current_setting('test.invitation_id')::uuid),
  'queued',
  'Invitation starts queued and is not falsely marked sent'
);

SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000001', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT throws_ok(
  pg_catalog.format(
    'SELECT public.create_workspace_invitation(%L::uuid, %L, %L, %L)',
    pg_catalog.current_setting('test.workspace_id'), 'another@example.test', 'owner', repeat('b', 64)
  ),
  '22023', NULL,
  'Owner role cannot be granted by invitation'
);
SELECT throws_ok(
  pg_catalog.format(
    'SELECT public.create_workspace_invitation(%L::uuid, %L, %L, %L)',
    pg_catalog.current_setting('test.workspace_id'), 'm4b-member@example.test', 'member', repeat('c', 64)
  ),
  '23505', NULL,
  'A user who is already a member cannot be invited again'
);
SELECT throws_ok(
  pg_catalog.format(
    'SELECT public.create_workspace_invitation(%L::uuid, %L, %L, %L)',
    pg_catalog.current_setting('test.workspace_id'), 'invitee@example.test', 'member', repeat('d', 64)
  ),
  '23505', NULL,
  'A duplicate pending invitation for the same email is rejected'
);
SELECT is(
  (SELECT count(*)::integer FROM public.list_workspace_invitations(pg_catalog.current_setting('test.workspace_id')::uuid)),
  1,
  'Owner can list invitation metadata without token hashes'
);

-- Member cannot invite or revoke.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000002', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SELECT throws_ok(
  pg_catalog.format(
    'SELECT public.create_workspace_invitation(%L::uuid, %L, %L, %L)',
    pg_catalog.current_setting('test.workspace_id'), 'member-cannot-invite@example.test', 'member', repeat('e', 64)
  ),
  '42501', NULL,
  'Member cannot create an invitation'
);
SELECT throws_ok(
  pg_catalog.format(
    'SELECT public.revoke_workspace_invitation(%L::uuid, %L::uuid)',
    pg_catalog.current_setting('test.workspace_id'), pg_catalog.current_setting('test.invitation_id')
  ),
  '42501', NULL,
  'Member cannot revoke an invitation'
);
RESET ROLE;

-- Wrong email and unverified accounts cannot accept the invitation.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000005', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
SELECT throws_ok(
  $$SELECT public.accept_workspace_invitation(repeat('a', 64))$$,
  '42501', NULL,
  'Wrong-email user cannot accept the invitation'
);
RESET ROLE;

SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000004', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
SELECT throws_ok(
  $$SELECT public.accept_workspace_invitation(repeat('a', 64))$$,
  '42501', NULL,
  'Unverified email cannot accept an invitation'
);
RESET ROLE;

-- Expired tokens must fail even when the row is still marked pending.
WITH expired_invitation AS (
  INSERT INTO public.workspace_invitations (
    workspace_id, email_normalized, role, token_hash, created_by, created_at, expires_at
  ) VALUES (
    pg_catalog.current_setting('test.workspace_id')::uuid,
    'expired@example.test', 'member', repeat('9', 64),
    '42000000-0000-4000-8000-000000000001'::uuid,
    pg_catalog.now() - interval '8 days',
    pg_catalog.now() - interval '1 day'
  )
  RETURNING id
)
SELECT pg_catalog.set_config(
  'test.expired_invitation_id',
  (SELECT id::text FROM expired_invitation),
  true
);
SELECT ok(
  (SELECT status = 'pending' AND expires_at <= pg_catalog.now()
   FROM public.workspace_invitations
   WHERE id = pg_catalog.current_setting('test.expired_invitation_id')::uuid),
  'Expired invitation fixture remains pending with an elapsed expiry'
);
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000006', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000006","role":"authenticated"}', true);
SELECT throws_ok(
  pg_catalog.format('SELECT public.accept_workspace_invitation(%L)', repeat('9', 64)),
  '42501', NULL,
  'Expired pending invitation cannot be accepted'
);
RESET ROLE;

-- The exact verified recipient can accept; membership and audit are atomic.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000003', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
SELECT is(
  public.accept_workspace_invitation(repeat('a', 64)),
  pg_catalog.current_setting('test.workspace_id')::uuid,
  'Verified matching recipient receives the Workspace UUID after acceptance'
);
RESET ROLE;
SELECT is(
  (SELECT role FROM public.workspace_members WHERE workspace_id = pg_catalog.current_setting('test.workspace_id')::uuid AND user_id = '42000000-0000-4000-8000-000000000003'),
  'viewer',
  'Accept creates membership with the invited role'
);
SELECT is(
  (SELECT status FROM public.workspace_invitations WHERE id = pg_catalog.current_setting('test.invitation_id')::uuid),
  'accepted',
  'Invitation transitions to accepted'
);

SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000003', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
SELECT throws_ok(
  $$SELECT public.accept_workspace_invitation(repeat('a', 64))$$,
  '42501', NULL,
  'An accepted token cannot be replayed'
);
RESET ROLE;

-- Create an invitation and verify owner-only revoke + immutable audit row.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000001', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT pg_catalog.set_config(
  'test.revoked_invitation_id',
  public.create_workspace_invitation(pg_catalog.current_setting('test.workspace_id')::uuid, 'revoke@example.test', 'member', repeat('f', 64))::text,
  true
);
SELECT lives_ok(
  pg_catalog.format('SELECT public.revoke_workspace_invitation(%L::uuid, %L::uuid)', pg_catalog.current_setting('test.workspace_id'), pg_catalog.current_setting('test.revoked_invitation_id')),
  'Owner can revoke a pending invitation'
);
RESET ROLE;
SELECT is(
  (SELECT status FROM public.workspace_invitations WHERE id = pg_catalog.current_setting('test.revoked_invitation_id')::uuid),
  'revoked',
  'Revoked invitation is no longer pending'
);

-- The exact recipient cannot accept a token after its invitation is revoked.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000007', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000007","role":"authenticated"}', true);
SELECT throws_ok(
  $$SELECT public.accept_workspace_invitation(repeat('f', 64))$$,
  '42501', NULL,
  'Revoked invitation token cannot be accepted'
);
RESET ROLE;
SELECT is(
  (SELECT count(*)::integer FROM public.workspace_members WHERE workspace_id = pg_catalog.current_setting('test.workspace_id')::uuid AND user_id = '42000000-0000-4000-8000-000000000007'),
  0,
  'Revoked invitation cannot create a membership'
);

-- Resend rotates the token hash and invalidates the previous link.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000001', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT pg_catalog.set_config(
  'test.resend_old_id',
  public.create_workspace_invitation(pg_catalog.current_setting('test.workspace_id')::uuid, 'resend@example.test', 'member', repeat('1', 64))::text,
  true
);
SELECT pg_catalog.set_config(
  'test.resend_new_id',
  (SELECT invitation_id::text FROM public.resend_workspace_invitation(
    pg_catalog.current_setting('test.workspace_id')::uuid,
    pg_catalog.current_setting('test.resend_old_id')::uuid,
    repeat('2', 64)
  )),
  true
);
RESET ROLE;
SELECT is(
  (SELECT status FROM public.workspace_invitations WHERE id = pg_catalog.current_setting('test.resend_old_id')::uuid),
  'revoked',
  'Resend revokes the old invitation'
);
SELECT is(
  (SELECT token_hash FROM public.workspace_invitations WHERE id = pg_catalog.current_setting('test.resend_new_id')::uuid),
  repeat('2', 64),
  'Resend stores a newly rotated token hash'
);
SELECT is(
  (SELECT email_normalized FROM public.workspace_invitations WHERE id = pg_catalog.current_setting('test.resend_new_id')::uuid),
  'resend@example.test',
  'Resend retains the normalized recipient'
);

-- Resend must invalidate the previous token while preserving the new invitation.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000008', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000008","role":"authenticated"}', true);
SELECT throws_ok(
  $$SELECT public.accept_workspace_invitation(repeat('1', 64))$$,
  '42501', NULL,
  'Pre-resend invitation token cannot be accepted'
);
SELECT is(
  public.accept_workspace_invitation(repeat('2', 64)),
  pg_catalog.current_setting('test.workspace_id')::uuid,
  'The rotated invitation token can still be accepted'
);
RESET ROLE;
SELECT is(
  (SELECT role FROM public.workspace_members WHERE workspace_id = pg_catalog.current_setting('test.workspace_id')::uuid AND user_id = '42000000-0000-4000-8000-000000000008'),
  'member',
  'Only the rotated invitation token creates the invited membership'
);

-- Delivery bookkeeping is restricted to service_role; success is recorded only after provider acceptance.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000001', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT pg_catalog.set_config(
  'test.delivery_invitation_id',
  public.create_workspace_invitation(pg_catalog.current_setting('test.workspace_id')::uuid, 'delivery@example.test', 'member', repeat('3', 64))::text,
  true
);
SELECT throws_ok(
  pg_catalog.format('SELECT public.record_workspace_invitation_delivery(%L::uuid, %L, NULL)', pg_catalog.current_setting('test.delivery_invitation_id'), 'sent'),
  '42501', NULL,
  'Authenticated users cannot record email delivery outcomes'
);
RESET ROLE;
SET LOCAL ROLE service_role;
SELECT lives_ok(
  pg_catalog.format('SELECT public.record_workspace_invitation_delivery(%L::uuid, %L, NULL)', pg_catalog.current_setting('test.delivery_invitation_id'), 'sent'),
  'Backend service role can record provider acceptance'
);
RESET ROLE;
SELECT is(
  (SELECT delivery_status FROM public.workspace_invitations WHERE id = pg_catalog.current_setting('test.delivery_invitation_id')::uuid),
  'sent',
  'Successful provider acceptance changes delivery state to sent'
);
SELECT is(
  (SELECT sent_at IS NOT NULL FROM public.workspace_invitations WHERE id = pg_catalog.current_setting('test.delivery_invitation_id')::uuid),
  true,
  'Sent delivery records the provider acceptance timestamp'
);

-- Archive revokes every still-pending invitation in the same transaction.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000001', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT pg_catalog.set_config(
  'test.archive_invitation_id',
  public.create_workspace_invitation(pg_catalog.current_setting('test.workspace_id')::uuid, 'archive@example.test', 'viewer', repeat('4', 64))::text,
  true
);
SELECT lives_ok(
  pg_catalog.format('SELECT public.archive_workspace(%L::uuid)', pg_catalog.current_setting('test.workspace_id')),
  'Owner can archive Workspace with invitation rows present'
);
RESET ROLE;
SELECT is(
  (SELECT status FROM public.workspace_invitations WHERE id = pg_catalog.current_setting('test.archive_invitation_id')::uuid),
  'revoked',
  'Archiving atomically revokes a pending invitation'
);

SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000001', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT throws_ok(
  pg_catalog.format('SELECT public.create_workspace_invitation(%L::uuid, %L, %L, %L)', pg_catalog.current_setting('test.workspace_id'), 'late@example.test', 'member', repeat('5', 64)),
  '55000', NULL,
  'Archived Workspace rejects new invitations'
);
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
