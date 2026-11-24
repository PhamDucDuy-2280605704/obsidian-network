-- OBSIDIAN NETWORK MODULE 4B: WORKSPACE INVITATIONS
-- Apply only after 20261123163755_workspace_core.sql has been applied locally.

CREATE TABLE public.workspace_invitations (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces (id) ON DELETE RESTRICT,
  email_normalized text NOT NULL,
  role text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  created_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  expires_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  accepted_at timestamptz,
  accepted_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  revoked_at timestamptz,
  revoked_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  delivery_status text NOT NULL DEFAULT 'queued',
  sent_at timestamptz,
  last_delivery_error_code text,
  CONSTRAINT workspace_invitations_email_format CHECK (
    email_normalized = pg_catalog.lower(pg_catalog.btrim(email_normalized))
    AND pg_catalog.char_length(email_normalized) BETWEEN 3 AND 254
    AND email_normalized ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
  ),
  CONSTRAINT workspace_invitations_role_values CHECK (role IN ('member', 'viewer')),
  CONSTRAINT workspace_invitations_token_hash_format CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  CONSTRAINT workspace_invitations_expiry_window CHECK (expires_at = created_at + interval '7 days'),
  CONSTRAINT workspace_invitations_status_values CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
  CONSTRAINT workspace_invitations_state_consistent CHECK (
    (status = 'pending' AND accepted_at IS NULL AND revoked_at IS NULL)
    OR (status = 'accepted' AND accepted_at IS NOT NULL AND revoked_at IS NULL)
    OR (status = 'revoked' AND accepted_at IS NULL AND revoked_at IS NOT NULL)
    OR (status = 'expired' AND accepted_at IS NULL AND revoked_at IS NULL)
  ),
  CONSTRAINT workspace_invitations_delivery_state CHECK (
    (delivery_status = 'queued' AND sent_at IS NULL AND last_delivery_error_code IS NULL)
    OR (delivery_status = 'sent' AND sent_at IS NOT NULL AND last_delivery_error_code IS NULL)
    OR (delivery_status = 'failed' AND sent_at IS NULL AND last_delivery_error_code IN (
      'provider_unavailable', 'rate_limited', 'invalid_recipient', 'unknown'
    ))
  )
);

CREATE UNIQUE INDEX workspace_invitations_one_pending_email_idx
  ON public.workspace_invitations (workspace_id, email_normalized)
  WHERE status = 'pending';

CREATE INDEX workspace_invitations_workspace_status_created_idx
  ON public.workspace_invitations (workspace_id, status, created_at DESC);

CREATE INDEX workspace_invitations_expiry_pending_idx
  ON public.workspace_invitations (expires_at)
  WHERE status = 'pending';

ALTER TABLE public.workspace_invitations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.workspace_invitations FROM PUBLIC, anon, authenticated, service_role;

ALTER TABLE public.workspace_audit_logs
  ADD CONSTRAINT workspace_audit_logs_invitation_fk
  FOREIGN KEY (invitation_id) REFERENCES public.workspace_invitations (id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.create_workspace_invitation(
  p_workspace_id uuid,
  p_email text,
  p_role text,
  p_token_hash text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
  v_actor_role text;
  v_workspace_status text;
  v_email text := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_email, '')));
  v_invitation_id uuid;
BEGIN
  IF v_actor_id IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;

  SELECT w.status INTO v_workspace_status
  FROM public.workspaces AS w
  WHERE w.id = p_workspace_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501'; END IF;

  v_actor_role := private.current_workspace_role(p_workspace_id);
  IF v_actor_role IS DISTINCT FROM 'owner' THEN
    RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501';
  END IF;
  IF v_workspace_status <> 'active' THEN
    RAISE EXCEPTION 'Workspace is archived' USING ERRCODE = '55000';
  END IF;

  IF p_role IS NULL OR p_role NOT IN ('member', 'viewer')
    OR pg_catalog.char_length(v_email) NOT BETWEEN 3 AND 254
    OR v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
    OR p_token_hash IS NULL OR p_token_hash !~ '^[0-9a-f]{64}$'
  THEN
    RAISE EXCEPTION 'Invalid invitation' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.workspace_members AS wm
    JOIN auth.users AS u ON u.id = wm.user_id
    WHERE wm.workspace_id = p_workspace_id
      AND pg_catalog.lower(pg_catalog.btrim(u.email)) = v_email
  ) THEN
    RAISE EXCEPTION 'Invitation cannot be created for an existing member' USING ERRCODE = '23505';
  END IF;

  UPDATE public.workspace_invitations
  SET status = 'expired'
  WHERE workspace_id = p_workspace_id
    AND email_normalized = v_email
    AND status = 'pending'
    AND expires_at <= pg_catalog.now();

  INSERT INTO public.workspace_invitations (
    workspace_id, email_normalized, role, token_hash, created_by, expires_at
  ) VALUES (
    p_workspace_id, v_email, p_role, p_token_hash, v_actor_id, pg_catalog.now() + interval '7 days'
  ) RETURNING id INTO v_invitation_id;

  INSERT INTO public.workspace_audit_logs (
    workspace_id, actor_user_id, action, invitation_id, metadata
  ) VALUES (
    p_workspace_id, v_actor_id, 'member_invited', v_invitation_id,
    pg_catalog.jsonb_build_object('role', p_role)
  );

  RETURN v_invitation_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.list_workspace_invitations(p_workspace_id uuid)
RETURNS TABLE (
  invitation_id uuid,
  email_normalized text,
  role text,
  created_at timestamptz,
  expires_at timestamptz,
  status text,
  delivery_status text,
  sent_at timestamptz,
  last_delivery_error_code text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR private.current_workspace_role(p_workspace_id) IS DISTINCT FROM 'owner' THEN
    RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT wi.id, wi.email_normalized, wi.role, wi.created_at, wi.expires_at,
         CASE WHEN wi.status = 'pending' AND wi.expires_at <= pg_catalog.now() THEN 'expired' ELSE wi.status END,
         wi.delivery_status, wi.sent_at, wi.last_delivery_error_code
  FROM public.workspace_invitations AS wi
  WHERE wi.workspace_id = p_workspace_id
  ORDER BY wi.created_at DESC, wi.id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.revoke_workspace_invitation(
  p_workspace_id uuid,
  p_invitation_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
  v_actor_role text;
  v_workspace_status text;
  v_invitation_status text;
BEGIN
  IF v_actor_id IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;

  SELECT w.status INTO v_workspace_status FROM public.workspaces AS w
  WHERE w.id = p_workspace_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501'; END IF;
  v_actor_role := private.current_workspace_role(p_workspace_id);
  IF v_actor_role IS DISTINCT FROM 'owner' THEN RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501'; END IF;
  IF v_workspace_status <> 'active' THEN RAISE EXCEPTION 'Workspace is archived' USING ERRCODE = '55000'; END IF;

  SELECT wi.status INTO v_invitation_status FROM public.workspace_invitations AS wi
  WHERE wi.id = p_invitation_id AND wi.workspace_id = p_workspace_id FOR UPDATE;
  IF NOT FOUND OR v_invitation_status <> 'pending' THEN
    RAISE EXCEPTION 'Invitation cannot be revoked' USING ERRCODE = '22023';
  END IF;

  UPDATE public.workspace_invitations
  SET status = 'revoked', revoked_at = pg_catalog.now(), revoked_by = v_actor_id
  WHERE id = p_invitation_id;

  INSERT INTO public.workspace_audit_logs (
    workspace_id, actor_user_id, action, invitation_id, metadata
  ) VALUES (
    p_workspace_id, v_actor_id, 'invitation_revoked', p_invitation_id,
    '{}'::jsonb
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.resend_workspace_invitation(
  p_workspace_id uuid,
  p_invitation_id uuid,
  p_new_token_hash text
)
RETURNS TABLE (invitation_id uuid, email_normalized text, role text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
  v_actor_role text;
  v_workspace_status text;
  v_old_status text;
  v_email text;
  v_role text;
  v_new_id uuid;
BEGIN
  IF v_actor_id IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;

  SELECT w.status INTO v_workspace_status FROM public.workspaces AS w
  WHERE w.id = p_workspace_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501'; END IF;
  v_actor_role := private.current_workspace_role(p_workspace_id);
  IF v_actor_role IS DISTINCT FROM 'owner' THEN RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501'; END IF;
  IF v_workspace_status <> 'active' THEN RAISE EXCEPTION 'Workspace is archived' USING ERRCODE = '55000'; END IF;
  IF p_new_token_hash IS NULL OR p_new_token_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Invalid invitation' USING ERRCODE = '22023';
  END IF;

  SELECT wi.status, wi.email_normalized, wi.role
  INTO v_old_status, v_email, v_role
  FROM public.workspace_invitations AS wi
  WHERE wi.id = p_invitation_id AND wi.workspace_id = p_workspace_id
  FOR UPDATE;
  IF NOT FOUND OR v_old_status NOT IN ('pending', 'expired') THEN
    RAISE EXCEPTION 'Invitation cannot be resent' USING ERRCODE = '22023';
  END IF;

  IF v_old_status = 'pending' THEN
    UPDATE public.workspace_invitations
    SET status = 'revoked', revoked_at = pg_catalog.now(), revoked_by = v_actor_id
    WHERE id = p_invitation_id;
    INSERT INTO public.workspace_audit_logs (
      workspace_id, actor_user_id, action, invitation_id, metadata
    ) VALUES (p_workspace_id, v_actor_id, 'invitation_revoked', p_invitation_id, '{}'::jsonb);
  ELSE
    UPDATE public.workspace_invitations SET status = 'expired' WHERE id = p_invitation_id;
  END IF;

  INSERT INTO public.workspace_invitations (
    workspace_id, email_normalized, role, token_hash, created_by, expires_at
  ) VALUES (
    p_workspace_id, v_email, v_role, p_new_token_hash, v_actor_id, pg_catalog.now() + interval '7 days'
  ) RETURNING id INTO v_new_id;

  INSERT INTO public.workspace_audit_logs (
    workspace_id, actor_user_id, action, invitation_id, metadata
  ) VALUES (
    p_workspace_id, v_actor_id, 'member_invited', v_new_id,
    pg_catalog.jsonb_build_object('role', v_role)
  );

  RETURN QUERY SELECT v_new_id, v_email, v_role;
END;
$function$;

CREATE OR REPLACE FUNCTION public.accept_workspace_invitation(p_token_hash text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
  v_email text;
  v_workspace_id uuid;
  v_invitation public.workspace_invitations%ROWTYPE;
  v_workspace_status text;
BEGIN
  IF v_actor_id IS NULL OR p_token_hash IS NULL OR p_token_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Invitation cannot be accepted' USING ERRCODE = '42501';
  END IF;

  SELECT pg_catalog.lower(pg_catalog.btrim(u.email))
  INTO v_email
  FROM auth.users AS u
  WHERE u.id = v_actor_id AND u.email_confirmed_at IS NOT NULL
  FOR SHARE;
  IF NOT FOUND OR v_email IS NULL THEN
    RAISE EXCEPTION 'Invitation cannot be accepted' USING ERRCODE = '42501';
  END IF;

  -- Lock order is Workspace then Invitation, matching archive/revoke/resend.
  -- This avoids deadlocks between a concurrent accept and Workspace archive.
  SELECT wi.workspace_id INTO v_workspace_id
  FROM public.workspace_invitations AS wi
  WHERE wi.token_hash = p_token_hash;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation cannot be accepted' USING ERRCODE = '42501';
  END IF;

  SELECT w.status INTO v_workspace_status
  FROM public.workspaces AS w
  WHERE w.id = v_workspace_id
  FOR UPDATE;
  IF NOT FOUND OR v_workspace_status <> 'active' THEN
    RAISE EXCEPTION 'Invitation cannot be accepted' USING ERRCODE = '42501';
  END IF;

  SELECT wi.* INTO v_invitation
  FROM public.workspace_invitations AS wi
  WHERE wi.workspace_id = v_workspace_id AND wi.token_hash = p_token_hash
  FOR UPDATE;
  IF NOT FOUND OR v_invitation.status <> 'pending'
    OR v_invitation.expires_at <= pg_catalog.now()
    OR v_invitation.email_normalized <> v_email
  THEN
    RAISE EXCEPTION 'Invitation cannot be accepted' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.workspace_members AS wm
    WHERE wm.workspace_id = v_invitation.workspace_id AND wm.user_id = v_actor_id
  ) THEN
    RAISE EXCEPTION 'Invitation cannot be accepted' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  VALUES (v_invitation.workspace_id, v_actor_id, v_invitation.role);

  UPDATE public.workspace_invitations
  SET status = 'accepted', accepted_at = pg_catalog.now(), accepted_by = v_actor_id
  WHERE id = v_invitation.id;

  INSERT INTO public.workspace_audit_logs (
    workspace_id, actor_user_id, action, invitation_id, target_user_id, metadata
  ) VALUES (
    v_invitation.workspace_id, v_actor_id, 'invitation_accepted', v_invitation.id, v_actor_id,
    pg_catalog.jsonb_build_object('role', v_invitation.role)
  );

  RETURN v_invitation.workspace_id;
END;
$function$;

-- Delivery bookkeeping is intentionally the only service_role-only function here.
CREATE OR REPLACE FUNCTION public.record_workspace_invitation_delivery(
  p_invitation_id uuid,
  p_delivery_status text,
  p_error_code text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF p_delivery_status NOT IN ('sent', 'failed') THEN
    RAISE EXCEPTION 'Invalid delivery status' USING ERRCODE = '22023';
  END IF;
  IF p_delivery_status = 'sent' AND p_error_code IS NOT NULL THEN
    RAISE EXCEPTION 'Invalid delivery status' USING ERRCODE = '22023';
  END IF;
  IF p_delivery_status = 'failed' AND (p_error_code IS NULL OR p_error_code NOT IN (
    'provider_unavailable', 'rate_limited', 'invalid_recipient', 'unknown'
  )) THEN
    RAISE EXCEPTION 'Invalid delivery status' USING ERRCODE = '22023';
  END IF;

  UPDATE public.workspace_invitations
  SET delivery_status = p_delivery_status,
      sent_at = CASE WHEN p_delivery_status = 'sent' THEN pg_catalog.now() ELSE NULL END,
      last_delivery_error_code = CASE WHEN p_delivery_status = 'failed' THEN p_error_code ELSE NULL END
  WHERE id = p_invitation_id AND status = 'pending';
END;
$function$;

-- Module 4B extends archive atomically to revoke all still-pending invitations.
CREATE OR REPLACE FUNCTION public.archive_workspace(p_workspace_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
  v_actor_role text;
  v_status text;
  v_invitation record;
BEGIN
  IF v_actor_id IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  SELECT w.status INTO v_status FROM public.workspaces AS w WHERE w.id = p_workspace_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501'; END IF;
  v_actor_role := private.current_workspace_role(p_workspace_id);
  IF v_actor_role IS DISTINCT FROM 'owner' THEN RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501'; END IF;
  IF v_status <> 'active' THEN RAISE EXCEPTION 'Workspace is not active' USING ERRCODE = '55000'; END IF;

  FOR v_invitation IN
    UPDATE public.workspace_invitations
    SET status = 'revoked', revoked_at = pg_catalog.now(), revoked_by = v_actor_id
    WHERE workspace_id = p_workspace_id AND status = 'pending'
    RETURNING id
  LOOP
    INSERT INTO public.workspace_audit_logs (
      workspace_id, actor_user_id, action, invitation_id, metadata
    ) VALUES (p_workspace_id, v_actor_id, 'invitation_revoked', v_invitation.id, '{}'::jsonb);
  END LOOP;

  UPDATE public.workspaces
  SET status = 'archived', archived_at = pg_catalog.now(), archived_by = v_actor_id
  WHERE id = p_workspace_id;

  INSERT INTO public.workspace_audit_logs (workspace_id, actor_user_id, action)
  VALUES (p_workspace_id, v_actor_id, 'workspace_archived');
END;
$function$;

REVOKE ALL ON FUNCTION public.create_workspace_invitation(uuid, text, text, text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.list_workspace_invitations(uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.revoke_workspace_invitation(uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.resend_workspace_invitation(uuid, uuid, text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.accept_workspace_invitation(text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.record_workspace_invitation_delivery(uuid, text, text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.create_workspace_invitation(uuid, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_workspace_invitations(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_workspace_invitation(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.resend_workspace_invitation(uuid, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_workspace_invitation(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_workspace_invitation_delivery(uuid, text, text) TO service_role;
