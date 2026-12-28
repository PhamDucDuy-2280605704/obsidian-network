-- OBSIDIAN NETWORK: pgTAP coverage for the atomic self-service deletion claim.
BEGIN;
SELECT no_plan();

INSERT INTO auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
VALUES
  ('73000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'claim-requested@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
  ('73000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'claim-review@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
  ('73000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'claim-approved@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
  ('73000000-0000-4000-8000-000000000007', 'authenticated', 'authenticated', 'claim-rejected@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
  ('73000000-0000-4000-8000-000000000009', 'authenticated', 'authenticated', 'claim-expired@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now());

INSERT INTO public.account_deletion_requests (id, user_id, status)
VALUES
  ('73000000-0000-4000-8000-000000000002', '73000000-0000-4000-8000-000000000001', 'requested'),
  ('73000000-0000-4000-8000-000000000004', '73000000-0000-4000-8000-000000000003', 'under_review'),
  ('73000000-0000-4000-8000-000000000006', '73000000-0000-4000-8000-000000000005', 'approved'),
  ('73000000-0000-4000-8000-000000000008', '73000000-0000-4000-8000-000000000007', 'rejected'),
  ('73000000-0000-4000-8000-00000000000a', '73000000-0000-4000-8000-000000000009', 'requested');

INSERT INTO public.account_deletion_confirmations (request_id, token_hash, expires_at)
VALUES
  ('73000000-0000-4000-8000-000000000002', pg_catalog.repeat('a', 64), pg_catalog.now() + interval '30 minutes'),
  ('73000000-0000-4000-8000-000000000004', pg_catalog.repeat('b', 64), pg_catalog.now() + interval '30 minutes'),
  ('73000000-0000-4000-8000-000000000006', pg_catalog.repeat('c', 64), pg_catalog.now() + interval '30 minutes'),
  ('73000000-0000-4000-8000-000000000008', pg_catalog.repeat('d', 64), pg_catalog.now() + interval '30 minutes'),
  ('73000000-0000-4000-8000-00000000000a', pg_catalog.repeat('e', 64), pg_catalog.now() - interval '1 minute');

SELECT ok(
  EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'account_deletion_requests'
      AND column_name = 'deletion_claimed_at'
  ),
  'Deletion requests store a recovery lease timestamp'
);

SELECT ok(
  NOT pg_catalog.has_function_privilege('anon', 'public.claim_account_deletion_request(text)'::regprocedure, 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('authenticated', 'public.claim_account_deletion_request(text)'::regprocedure, 'EXECUTE')
  AND pg_catalog.has_function_privilege('service_role', 'public.claim_account_deletion_request(text)'::regprocedure, 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('anon', 'public.release_account_deletion_claim(uuid,timestamptz,timestamptz)'::regprocedure, 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('authenticated', 'public.release_account_deletion_claim(uuid,timestamptz,timestamptz)'::regprocedure, 'EXECUTE')
  AND pg_catalog.has_function_privilege('service_role', 'public.release_account_deletion_claim(uuid,timestamptz,timestamptz)'::regprocedure, 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('anon', 'public.retry_account_deletion_claim(text)'::regprocedure, 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('authenticated', 'public.retry_account_deletion_claim(text)'::regprocedure, 'EXECUTE')
  AND pg_catalog.has_function_privilege('service_role', 'public.retry_account_deletion_claim(text)'::regprocedure, 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('anon', 'public.renew_account_deletion_claim(uuid,timestamptz,timestamptz)'::regprocedure, 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('authenticated', 'public.renew_account_deletion_claim(uuid,timestamptz,timestamptz)'::regprocedure, 'EXECUTE')
  AND pg_catalog.has_function_privilege('service_role', 'public.renew_account_deletion_claim(uuid,timestamptz,timestamptz)'::regprocedure, 'EXECUTE'),
  'Atomic claim, release and stale-retry RPCs are executable only by service_role'
);

SET LOCAL ROLE service_role;
SELECT is(
  (SELECT pg_catalog.count(*) FROM public.claim_account_deletion_request(pg_catalog.repeat('a', 64))),
  1::bigint,
  'A valid unexpired token atomically claims a requested account deletion'
);
SELECT is(
  (SELECT status FROM public.account_deletion_requests WHERE id = '73000000-0000-4000-8000-000000000002'),
  'deleting'::text,
  'A successful claim moves the request into the durable deleting state'
);
SELECT ok(
  (SELECT confirmed_at IS NOT NULL FROM public.account_deletion_confirmations WHERE request_id = '73000000-0000-4000-8000-000000000002'),
  'The token is consumed in the same claim transaction'
);
SELECT ok(
  (SELECT deletion_claimed_at IS NOT NULL FROM public.account_deletion_requests WHERE id = '73000000-0000-4000-8000-000000000002'),
  'The claim writes a durable recovery lease timestamp'
);
SELECT is(
  (SELECT pg_catalog.count(*) FROM public.retry_account_deletion_claim(pg_catalog.repeat('a', 64))),
  0::bigint,
  'A consumed claim cannot be retried before the recovery lease expires'
);
SELECT is(
  (SELECT pg_catalog.count(*) FROM public.claim_account_deletion_request(pg_catalog.repeat('a', 64))),
  0::bigint,
  'A consumed token cannot claim the same request twice'
);
RESET ROLE;
SELECT throws_ok(
  $$UPDATE public.account_deletion_requests SET status = 'under_review' WHERE id = '73000000-0000-4000-8000-000000000002'$$,
  'P0001',
  NULL,
  'An in-progress deletion cannot be moved into administrative review'
);
SET LOCAL ROLE service_role;

-- A timestamp from an older claim cannot release a later claim.
SELECT is(
  public.release_account_deletion_claim(
    '73000000-0000-4000-8000-000000000002',
    (SELECT confirmed_at FROM public.account_deletion_confirmations WHERE request_id = '73000000-0000-4000-8000-000000000002'),
    (SELECT confirmed_at - interval '1 millisecond' FROM public.account_deletion_confirmations WHERE request_id = '73000000-0000-4000-8000-000000000002')
  ),
  false,
  'A stale claim timestamp cannot release the current request'
);
SELECT is(
  public.release_account_deletion_claim(
    '73000000-0000-4000-8000-000000000002',
    (SELECT confirmed_at FROM public.account_deletion_confirmations WHERE request_id = '73000000-0000-4000-8000-000000000002'),
    (SELECT confirmed_at FROM public.account_deletion_confirmations WHERE request_id = '73000000-0000-4000-8000-000000000002')
  ),
  true,
  'A failed Auth deletion can release its exact claim while the user still exists'
);
SELECT is(
  (SELECT status FROM public.account_deletion_requests WHERE id = '73000000-0000-4000-8000-000000000002'),
  'requested'::text,
  'Releasing a valid claim restores the request to requested'
);
SELECT ok(
  (SELECT confirmed_at IS NULL FROM public.account_deletion_confirmations WHERE request_id = '73000000-0000-4000-8000-000000000002'),
  'Releasing a valid claim restores the token to unused state'
);
SELECT is(
  (SELECT pg_catalog.count(*) FROM public.claim_account_deletion_request(pg_catalog.repeat('a', 64))),
  1::bigint,
  'A released unexpired token can be claimed again'
);
RESET ROLE;
UPDATE public.account_deletion_requests
SET deletion_claimed_at = pg_catalog.clock_timestamp() - interval '6 minutes'
WHERE id = '73000000-0000-4000-8000-000000000002';
SET LOCAL ROLE service_role;
SELECT is(
  (SELECT pg_catalog.count(*) FROM public.retry_account_deletion_claim(pg_catalog.repeat('a', 64))),
  1::bigint,
  'The same consumed token can resume a stale in-progress Auth deletion'
);
SELECT is(
  (SELECT pg_catalog.count(*) FROM public.retry_account_deletion_claim(pg_catalog.repeat('a', 64))),
  0::bigint,
  'A resumed deletion receives a fresh lease that blocks concurrent retries'
);
SELECT is(
  public.release_account_deletion_claim(
    '73000000-0000-4000-8000-000000000002',
    (SELECT confirmed_at FROM public.account_deletion_confirmations WHERE request_id = '73000000-0000-4000-8000-000000000002'),
    (SELECT confirmed_at FROM public.account_deletion_confirmations WHERE request_id = '73000000-0000-4000-8000-000000000002')
  ),
  false,
  'an older worker cannot release a renewed claim'
);

SELECT ok(
  public.renew_account_deletion_claim(
    '73000000-0000-4000-8000-000000000002',
    (SELECT confirmed_at FROM public.account_deletion_confirmations WHERE request_id = '73000000-0000-4000-8000-000000000002'),
    (SELECT deletion_claimed_at FROM public.account_deletion_requests WHERE id = '73000000-0000-4000-8000-000000000002')
  ) IS NOT NULL,
  'The active Auth deletion worker can renew its own lease'
);

SELECT is(
  (SELECT pg_catalog.count(*) FROM public.claim_account_deletion_request(pg_catalog.repeat('b', 64))),
  0::bigint,
  'A request already under administrative review cannot be claimed'
);
SELECT is(
  (SELECT pg_catalog.count(*) FROM public.claim_account_deletion_request(pg_catalog.repeat('c', 64))),
  0::bigint,
  'An approved request cannot be claimed through the self-service route'
);
SELECT is(
  (SELECT pg_catalog.count(*) FROM public.claim_account_deletion_request(pg_catalog.repeat('d', 64))),
  0::bigint,
  'A rejected request cannot be claimed through the self-service route'
);
SELECT is(
  (SELECT pg_catalog.count(*) FROM public.claim_account_deletion_request(pg_catalog.repeat('e', 64))),
  0::bigint,
  'An expired token cannot claim a requested account deletion'
);
SELECT is(
  (SELECT pg_catalog.count(*) FROM public.claim_account_deletion_request('not-a-sha256-hash')),
  0::bigint,
  'A malformed token hash is rejected without changing state'
);

RESET ROLE;

-- Emulate the FK effect of Auth Admin deletion. A released claim was re-claimed above.
DELETE FROM auth.users
WHERE id = '73000000-0000-4000-8000-000000000001';

SET LOCAL ROLE service_role;
SELECT is(
  public.release_account_deletion_claim(
    '73000000-0000-4000-8000-000000000002',
    (SELECT confirmed_at FROM public.account_deletion_confirmations WHERE request_id = '73000000-0000-4000-8000-000000000002'),
    (SELECT deletion_claimed_at FROM public.account_deletion_requests WHERE id = '73000000-0000-4000-8000-000000000002')
  ),
  false,
  'A claim cannot be released after the Auth foreign key proves the user was deleted'
);
SELECT is(
  public.complete_account_deletion_request('73000000-0000-4000-8000-000000000002'),
  true,
  'Finalization succeeds only after Auth deletion follows an atomic claim'
);
SELECT is(
  (SELECT status FROM public.account_deletion_requests WHERE id = '73000000-0000-4000-8000-000000000002'),
  'fulfilled'::text,
  'Successful finalization moves deleting to fulfilled'
);
SELECT is(
  public.complete_account_deletion_request('73000000-0000-4000-8000-000000000002'),
  true,
  'Finalization remains idempotent after fulfilled'
);
RESET ROLE;

SELECT is(
  (SELECT user_id FROM public.account_deletion_requests WHERE id = '73000000-0000-4000-8000-000000000004'),
  '73000000-0000-4000-8000-000000000003'::uuid,
  'A request rejected by the claim retains its Auth user link'
);
SELECT is(
  (SELECT status FROM public.account_deletion_requests WHERE id = '73000000-0000-4000-8000-000000000004'),
  'under_review'::text,
  'A request rejected by the claim remains under review'
);

SELECT * FROM finish();
ROLLBACK;
