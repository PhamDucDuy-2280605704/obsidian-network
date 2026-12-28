-- OBSIDIAN NETWORK: atomically claim self-service account deletion before calling Auth Admin.
-- The durable `deleting` state closes the race between the page's status check and Auth deletion.

ALTER TABLE public.account_deletion_requests
  ADD COLUMN IF NOT EXISTS deletion_claimed_at timestamptz;

ALTER TABLE public.account_deletion_requests
  DROP CONSTRAINT IF EXISTS account_deletion_requests_status_check;

ALTER TABLE public.account_deletion_requests
  ADD CONSTRAINT account_deletion_requests_status_check
  CHECK (status IN ('requested', 'under_review', 'approved', 'rejected', 'deleting', 'fulfilled'));

DROP INDEX IF EXISTS public.account_deletion_requests_one_open_per_user;
CREATE UNIQUE INDEX account_deletion_requests_one_open_per_user
  ON public.account_deletion_requests (user_id)
  WHERE user_id IS NOT NULL
    AND status IN ('requested', 'under_review', 'approved', 'deleting');

-- While an account is being deleted, an administrative status update must not
-- move the request into a review/rejection state after the destructive Auth call.
CREATE OR REPLACE FUNCTION public.guard_account_deletion_request_status_transition()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  IF NEW.status = 'deleting' AND OLD.status <> 'requested' THEN
    RAISE EXCEPTION 'Account deletion can enter deleting only from requested'
      USING ERRCODE = 'P0001';
  END IF;

  IF OLD.status = 'deleting' AND NEW.status NOT IN ('deleting', 'requested', 'fulfilled') THEN
    RAISE EXCEPTION 'An account deletion in progress cannot move to another review state'
      USING ERRCODE = 'P0001';
  END IF;

  IF NEW.status = 'fulfilled' AND OLD.status <> 'deleting' THEN
    RAISE EXCEPTION 'An account deletion can be fulfilled only from deleting'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.guard_account_deletion_request_status_transition()
  FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS account_deletion_request_status_transition_guard
  ON public.account_deletion_requests;
CREATE TRIGGER account_deletion_request_status_transition_guard
  BEFORE UPDATE OF status ON public.account_deletion_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_account_deletion_request_status_transition();

-- Reconcile valid consumed confirmations left by the previous application flow.
-- user_id NULL means Auth already deleted and only history finalization remains;
-- a linked user_id means the old process stopped before Auth deletion and can retry
-- after the new five-minute recovery lease expires.
UPDATE public.account_deletion_requests AS r
SET status = 'deleting',
    deletion_claimed_at = pg_catalog.clock_timestamp()
FROM public.account_deletion_confirmations AS c
WHERE c.request_id = r.id
  AND r.status = 'requested'
  AND c.token_hash IS NOT NULL
  AND c.confirmed_at IS NOT NULL
  AND c.expires_at IS NOT NULL
  AND c.expires_at > c.confirmed_at;

-- This RPC locks both rows, validates the still-pending request and unused
-- unexpired token, then changes the request to `deleting` and consumes the
-- token in the same transaction. It returns the exact timestamp for safe release.
CREATE OR REPLACE FUNCTION public.claim_account_deletion_request(p_token_hash text)
RETURNS TABLE (request_id uuid, user_id uuid, confirmed_at timestamptz, claimed_at timestamptz)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_request_id uuid;
  v_user_id uuid;
  v_expires_at timestamptz;
  v_now timestamptz;
BEGIN
  IF p_token_hash IS NULL OR p_token_hash !~ '^[0-9a-f]{64}$' THEN
    RETURN;
  END IF;

  SELECT r.id, r.user_id, c.expires_at
  INTO v_request_id, v_user_id, v_expires_at
  FROM public.account_deletion_requests AS r
  JOIN public.account_deletion_confirmations AS c
    ON c.request_id = r.id
  WHERE c.token_hash = p_token_hash
    AND c.confirmed_at IS NULL
    AND r.status = 'requested'
    AND r.user_id IS NOT NULL
  FOR UPDATE OF r, c;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  -- Evaluate expiry after any row-lock wait, not before it.
  v_now := pg_catalog.clock_timestamp();
  IF v_expires_at IS NULL OR v_expires_at <= v_now THEN
    RETURN;
  END IF;

  UPDATE public.account_deletion_requests
  SET status = 'deleting',
      deletion_claimed_at = v_now
  WHERE id = v_request_id
    AND user_id = v_user_id
    AND status = 'requested';

  IF NOT FOUND THEN
    RETURN;
  END IF;

  UPDATE public.account_deletion_confirmations
  SET confirmed_at = v_now
  WHERE account_deletion_confirmations.request_id = v_request_id
    AND token_hash = p_token_hash
    AND confirmed_at IS NULL
    AND expires_at > v_now;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Account deletion confirmation could not be consumed atomically'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN QUERY SELECT v_request_id, v_user_id, v_now, v_now;
END;
$function$;

REVOKE ALL ON FUNCTION public.claim_account_deletion_request(text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.claim_account_deletion_request(text)
  TO service_role;

-- Reclaim an already-consumed confirmation only after the prior attempt's
-- five-minute lease expires. This recovers a server crash after the atomic claim
-- but before/while the external Auth deletion call was completed.
CREATE OR REPLACE FUNCTION public.retry_account_deletion_claim(p_token_hash text)
RETURNS TABLE (request_id uuid, user_id uuid, confirmed_at timestamptz, claimed_at timestamptz)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_request_id uuid;
  v_user_id uuid;
  v_confirmed_at timestamptz;
  v_claimed_at timestamptz;
  v_now timestamptz;
BEGIN
  IF p_token_hash IS NULL OR p_token_hash !~ '^[0-9a-f]{64}$' THEN
    RETURN;
  END IF;

  SELECT r.id, r.user_id, c.confirmed_at, r.deletion_claimed_at
  INTO v_request_id, v_user_id, v_confirmed_at, v_claimed_at
  FROM public.account_deletion_requests AS r
  JOIN public.account_deletion_confirmations AS c
    ON c.request_id = r.id
  WHERE c.token_hash = p_token_hash
    AND c.confirmed_at IS NOT NULL
    AND c.expires_at IS NOT NULL
    AND c.expires_at > c.confirmed_at
    AND r.status = 'deleting'
    AND r.user_id IS NOT NULL
  FOR UPDATE OF r, c;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  v_now := pg_catalog.clock_timestamp();
  IF v_claimed_at IS NOT NULL
    AND v_claimed_at > v_now - interval '5 minutes'
  THEN
    RETURN;
  END IF;

  UPDATE public.account_deletion_requests
  SET deletion_claimed_at = v_now
  WHERE id = v_request_id
    AND user_id = v_user_id
    AND status = 'deleting'
    AND deletion_claimed_at IS NOT DISTINCT FROM v_claimed_at;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  RETURN QUERY SELECT v_request_id, v_user_id, v_confirmed_at, v_now;
END;
$function$;

REVOKE ALL ON FUNCTION public.retry_account_deletion_claim(text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.retry_account_deletion_claim(text)
  TO service_role;

-- Keep a live Auth Admin request from looking stale. Every heartbeat rotates
-- the lease timestamp; an older worker can no longer release a newer lease.
CREATE OR REPLACE FUNCTION public.renew_account_deletion_claim(
  p_request_id uuid,
  p_confirmed_at timestamptz,
  p_claimed_at timestamptz
)
RETURNS timestamptz
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_now timestamptz;
BEGIN
  IF p_request_id IS NULL OR p_confirmed_at IS NULL OR p_claimed_at IS NULL THEN
    RETURN NULL;
  END IF;

  PERFORM 1
  FROM public.account_deletion_requests AS r
  JOIN public.account_deletion_confirmations AS c
    ON c.request_id = r.id
  WHERE r.id = p_request_id
    AND r.status = 'deleting'
    AND r.user_id IS NOT NULL
    AND r.deletion_claimed_at = p_claimed_at
    AND c.confirmed_at = p_confirmed_at
  FOR UPDATE OF r, c;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  v_now := pg_catalog.clock_timestamp();
  UPDATE public.account_deletion_requests
  SET deletion_claimed_at = v_now
  WHERE id = p_request_id
    AND status = 'deleting'
    AND deletion_claimed_at = p_claimed_at;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN v_now;
END;
$function$;

REVOKE ALL ON FUNCTION public.renew_account_deletion_claim(uuid, timestamptz, timestamptz)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.renew_account_deletion_claim(uuid, timestamptz, timestamptz)
  TO service_role;

-- Release only a claim created by this POST, and only while the FK still proves
-- the Auth user exists. A stale request cannot release a newer token claim.
CREATE OR REPLACE FUNCTION public.release_account_deletion_claim(
  p_request_id uuid,
  p_confirmed_at timestamptz,
  p_claimed_at timestamptz
)
RETURNS boolean
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid;
BEGIN
  IF p_request_id IS NULL OR p_confirmed_at IS NULL OR p_claimed_at IS NULL THEN
    RETURN false;
  END IF;

  SELECT r.user_id
  INTO v_user_id
  FROM public.account_deletion_requests AS r
  JOIN public.account_deletion_confirmations AS c
    ON c.request_id = r.id
  WHERE r.id = p_request_id
    AND r.status = 'deleting'
    AND r.user_id IS NOT NULL
    AND r.deletion_claimed_at = p_claimed_at
    AND c.confirmed_at = p_confirmed_at
  FOR UPDATE OF r, c;

  IF NOT FOUND OR v_user_id IS NULL THEN
    RETURN false;
  END IF;

  UPDATE public.account_deletion_requests
  SET status = 'requested',
      deletion_claimed_at = NULL
  WHERE id = p_request_id
    AND status = 'deleting'
    AND user_id = v_user_id
    AND deletion_claimed_at = p_claimed_at;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  UPDATE public.account_deletion_confirmations
  SET confirmed_at = NULL
  WHERE request_id = p_request_id
    AND confirmed_at = p_confirmed_at;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Account deletion claim could not be released atomically'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.release_account_deletion_claim(uuid, timestamptz, timestamptz)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.release_account_deletion_claim(uuid, timestamptz, timestamptz)
  TO service_role;

-- Update the existing finalizer to accept only the durable in-progress state.
-- The already-fulfilled replay branch remains an idempotent successful no-op.
CREATE OR REPLACE FUNCTION public.complete_account_deletion_request(p_request_id uuid)
RETURNS boolean
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid;
  v_status text;
  v_token_hash text;
  v_confirmed_at timestamptz;
  v_expires_at timestamptz;
BEGIN
  IF p_request_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT r.user_id, r.status, c.token_hash, c.confirmed_at, c.expires_at
  INTO v_user_id, v_status, v_token_hash, v_confirmed_at, v_expires_at
  FROM public.account_deletion_requests AS r
  JOIN public.account_deletion_confirmations AS c
    ON c.request_id = r.id
  WHERE r.id = p_request_id
  FOR UPDATE OF r, c;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF v_user_id IS NULL
    AND v_status = 'fulfilled'
    AND v_token_hash IS NOT NULL
    AND v_confirmed_at IS NOT NULL
    AND v_expires_at IS NULL
  THEN
    RETURN true;
  END IF;

  IF v_user_id IS NOT NULL
    OR v_status <> 'deleting'
    OR v_token_hash IS NULL
    OR v_confirmed_at IS NULL
    OR v_expires_at IS NULL
    OR v_expires_at <= v_confirmed_at
  THEN
    RETURN false;
  END IF;

  UPDATE public.account_deletion_requests
  SET status = 'fulfilled',
      deletion_claimed_at = NULL
  WHERE id = p_request_id
    AND user_id IS NULL
    AND status = 'deleting';

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- Keep only the one-way hash as an idempotency proof for a repeated POST.
  -- It is permanently consumed (confirmed_at stays set) and cannot claim again.
  UPDATE public.account_deletion_confirmations
  SET expires_at = NULL
  WHERE request_id = p_request_id
    AND token_hash IS NOT NULL
    AND confirmed_at IS NOT NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Deletion confirmation state could not be finalized'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.complete_account_deletion_request(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.complete_account_deletion_request(uuid)
  TO service_role;
