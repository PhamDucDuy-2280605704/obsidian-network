-- Correct PL/pgSQL output-parameter name collisions in the atomic account-deletion claim RPCs.
-- This is an additive local migration; do not apply it to Supabase Hosted without review/approval.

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

  v_now := pg_catalog.clock_timestamp();
  IF v_expires_at IS NULL OR v_expires_at <= v_now THEN
    RETURN;
  END IF;

  UPDATE public.account_deletion_requests AS request
  SET status = 'deleting',
      deletion_claimed_at = v_now
  WHERE request.id = v_request_id
    AND request.user_id = v_user_id
    AND request.status = 'requested';

  IF NOT FOUND THEN
    RETURN;
  END IF;

  UPDATE public.account_deletion_confirmations AS confirmation
  SET confirmed_at = v_now
  WHERE confirmation.request_id = v_request_id
    AND confirmation.token_hash = p_token_hash
    AND confirmation.confirmed_at IS NULL
    AND confirmation.expires_at > v_now;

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

  UPDATE public.account_deletion_requests AS request
  SET deletion_claimed_at = v_now
  WHERE request.id = v_request_id
    AND request.user_id = v_user_id
    AND request.status = 'deleting'
    AND request.deletion_claimed_at IS NOT DISTINCT FROM v_claimed_at;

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