-- Finalize the retained deletion request after Supabase Auth successfully deletes the user.
-- The Auth Admin API call is outside PostgreSQL's transaction; this server-only RPC
-- closes the request state and removes the consumed one-time token hash afterward.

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

  -- A repeated call after a committed finalization is a successful no-op.
  -- This also makes a retry safe if the first RPC response was lost in transit.
  IF v_user_id IS NULL
    AND v_status = 'fulfilled'
    AND v_token_hash IS NULL
    AND v_confirmed_at IS NOT NULL
    AND v_expires_at IS NULL
  THEN
    RETURN true;
  END IF;

  -- Auth deletion must already have applied ON DELETE SET NULL, and the email
  -- confirmation must have been consumed. This prevents closing a live request.
  IF v_user_id IS NOT NULL
    OR v_status <> 'requested'
    OR v_token_hash IS NULL
    OR v_confirmed_at IS NULL
    OR v_expires_at IS NULL
    OR v_expires_at <= v_confirmed_at
  THEN
    RETURN false;
  END IF;

  UPDATE public.account_deletion_requests
  SET status = 'fulfilled'
  WHERE id = p_request_id
    AND user_id IS NULL
    AND status = 'requested';

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- Preserve sent_at/confirmed_at as minimal history; remove the consumed token.
  UPDATE public.account_deletion_confirmations
  SET token_hash = NULL,
      expires_at = NULL
  WHERE request_id = p_request_id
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
