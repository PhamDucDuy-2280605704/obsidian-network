-- OBSIDIAN NETWORK MODULE 4A: WORKSPACE CORE
-- Local-first migration. Invitation tables and delivery flow belong to Module 4B.

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA private TO authenticated;

CREATE TABLE public.workspaces (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'active',
  created_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  archived_at timestamptz,
  archived_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT workspaces_name_trimmed_length
    CHECK (name = pg_catalog.btrim(name) AND pg_catalog.char_length(name) BETWEEN 1 AND 100),
  CONSTRAINT workspaces_slug_format
    CHECK (
      slug = pg_catalog.lower(slug)
      AND pg_catalog.char_length(slug) BETWEEN 3 AND 48
      AND slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    ),
  CONSTRAINT workspaces_description_trimmed_length
    CHECK (
      description IS NULL
      OR (description = pg_catalog.btrim(description) AND pg_catalog.char_length(description) <= 500)
    ),
  CONSTRAINT workspaces_status_values
    CHECK (status IN ('active', 'archived')),
  CONSTRAINT workspaces_archive_state_consistent
    CHECK (
      (status = 'active' AND archived_at IS NULL AND archived_by IS NULL)
      OR (status = 'archived' AND archived_at IS NOT NULL)
    )
);

CREATE UNIQUE INDEX workspaces_slug_unique_idx
  ON public.workspaces (slug);

CREATE TABLE public.workspace_members (
  workspace_id uuid NOT NULL REFERENCES public.workspaces (id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE RESTRICT,
  role text NOT NULL,
  joined_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT workspace_members_pkey PRIMARY KEY (workspace_id, user_id),
  CONSTRAINT workspace_members_role_values
    CHECK (role IN ('owner', 'member', 'viewer'))
);

CREATE UNIQUE INDEX workspace_members_one_owner_per_workspace_idx
  ON public.workspace_members (workspace_id)
  WHERE role = 'owner';

CREATE INDEX workspace_members_user_workspace_idx
  ON public.workspace_members (user_id, workspace_id);

CREATE TABLE public.workspace_audit_logs (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces (id) ON DELETE RESTRICT,
  actor_user_id uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  action text NOT NULL,
  target_user_id uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  invitation_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT workspace_audit_logs_action_values CHECK (
    action IN (
      'workspace_created',
      'workspace_updated',
      'workspace_slug_changed',
      'member_invited',
      'invitation_revoked',
      'invitation_accepted',
      'member_removed',
      'member_role_changed',
      'owner_transferred',
      'workspace_archived',
      'workspace_restored'
    )
  ),
  CONSTRAINT workspace_audit_logs_metadata_object
    CHECK (pg_catalog.jsonb_typeof(metadata) = 'object'),
  CONSTRAINT workspace_audit_logs_metadata_keys_allowlist CHECK (
    CASE action
      WHEN 'workspace_created' THEN metadata - ARRAY['slug']::text[] = '{}'::jsonb
      WHEN 'workspace_updated' THEN metadata - ARRAY['changed_fields']::text[] = '{}'::jsonb
      WHEN 'workspace_slug_changed' THEN metadata - ARRAY['old_slug', 'new_slug']::text[] = '{}'::jsonb
      WHEN 'member_invited' THEN metadata - ARRAY['role']::text[] = '{}'::jsonb
      WHEN 'invitation_revoked' THEN metadata - ARRAY['role']::text[] = '{}'::jsonb
      WHEN 'invitation_accepted' THEN metadata - ARRAY['role']::text[] = '{}'::jsonb
      WHEN 'member_removed' THEN metadata - ARRAY['removed_role']::text[] = '{}'::jsonb
      WHEN 'member_role_changed' THEN metadata - ARRAY['old_role', 'new_role']::text[] = '{}'::jsonb
      WHEN 'owner_transferred' THEN metadata - ARRAY['former_owner_role']::text[] = '{}'::jsonb
      WHEN 'workspace_archived' THEN metadata = '{}'::jsonb
      WHEN 'workspace_restored' THEN metadata = '{}'::jsonb
      ELSE false
    END
  )
);

CREATE INDEX workspace_audit_logs_workspace_created_idx
  ON public.workspace_audit_logs (workspace_id, created_at DESC);

CREATE OR REPLACE FUNCTION private.is_workspace_member(p_workspace_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.workspace_members AS wm
    WHERE wm.workspace_id = p_workspace_id
      AND wm.user_id = auth.uid()
  );
$function$;

CREATE OR REPLACE FUNCTION private.current_workspace_role(p_workspace_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT wm.role
  FROM public.workspace_members AS wm
  WHERE wm.workspace_id = p_workspace_id
    AND wm.user_id = auth.uid();
$function$;

CREATE OR REPLACE FUNCTION private.set_workspace_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$function$;

CREATE TRIGGER workspaces_set_updated_at
BEFORE UPDATE ON public.workspaces
FOR EACH ROW
EXECUTE FUNCTION private.set_workspace_updated_at();

CREATE OR REPLACE FUNCTION private.enforce_workspace_owner_invariant()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_workspace_ids uuid[];
  v_workspace_id uuid;
  v_owner_count integer;
BEGIN
  IF TG_TABLE_NAME = 'workspaces' THEN
    v_workspace_ids := ARRAY[NEW.id];
  ELSIF TG_OP = 'INSERT' THEN
    v_workspace_ids := ARRAY[NEW.workspace_id];
  ELSIF TG_OP = 'DELETE' THEN
    v_workspace_ids := ARRAY[OLD.workspace_id];
  ELSE
    v_workspace_ids := ARRAY[OLD.workspace_id, NEW.workspace_id];
  END IF;

  FOREACH v_workspace_id IN ARRAY v_workspace_ids LOOP
    IF v_workspace_id IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM public.workspaces AS w
        WHERE w.id = v_workspace_id
      )
    THEN
      SELECT pg_catalog.count(*)::integer
      INTO v_owner_count
      FROM public.workspace_members AS wm
      WHERE wm.workspace_id = v_workspace_id
        AND wm.role = 'owner';

      IF v_owner_count <> 1 THEN
        RAISE EXCEPTION 'Workspace must have exactly one owner'
          USING ERRCODE = '23514', CONSTRAINT = 'workspace_exactly_one_owner';
      END IF;
    END IF;
  END LOOP;

  RETURN NULL;
END;
$function$;

CREATE CONSTRAINT TRIGGER workspaces_owner_invariant
AFTER INSERT ON public.workspaces
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION private.enforce_workspace_owner_invariant();

CREATE CONSTRAINT TRIGGER workspace_members_owner_invariant
AFTER INSERT OR UPDATE OR DELETE ON public.workspace_members
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION private.enforce_workspace_owner_invariant();

ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_audit_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.workspaces FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE public.workspace_members FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE public.workspace_audit_logs FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT ON TABLE public.workspaces TO authenticated;
GRANT SELECT ON TABLE public.workspace_members TO authenticated;

CREATE POLICY workspaces_select_for_members
ON public.workspaces
FOR SELECT
TO authenticated
USING ((SELECT private.is_workspace_member(id)));

CREATE POLICY workspace_members_select_for_members
ON public.workspace_members
FOR SELECT
TO authenticated
USING ((SELECT private.is_workspace_member(workspace_id)));

REVOKE ALL ON FUNCTION private.is_workspace_member(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_workspace_member(uuid) TO authenticated;
REVOKE ALL ON FUNCTION private.current_workspace_role(uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.set_workspace_updated_at() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.enforce_workspace_owner_invariant() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.create_workspace(
  p_name text,
  p_slug text,
  p_description text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
  v_name text := pg_catalog.btrim(COALESCE(p_name, ''));
  v_slug text := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_slug, '')));
  v_description text := NULLIF(pg_catalog.btrim(COALESCE(p_description, '')), '');
  v_workspace_id uuid;
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  -- Business flow requires a confirmed email before creating a Workspace.
  -- Lock the Auth row so the verification state cannot change mid-operation.
  PERFORM 1
  FROM auth.users AS u
  WHERE u.id = v_actor_id
    AND u.email_confirmed_at IS NOT NULL
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Verified email required' USING ERRCODE = '42501';
  END IF;

  IF pg_catalog.char_length(v_name) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Invalid workspace name' USING ERRCODE = '22023';
  END IF;
  IF pg_catalog.char_length(v_slug) NOT BETWEEN 3 AND 48
    OR v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
  THEN
    RAISE EXCEPTION 'Invalid workspace slug' USING ERRCODE = '22023';
  END IF;
  IF v_description IS NOT NULL AND pg_catalog.char_length(v_description) > 500 THEN
    RAISE EXCEPTION 'Invalid workspace description' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.workspaces (name, slug, description, created_by)
  VALUES (v_name, v_slug, v_description, v_actor_id)
  RETURNING id INTO v_workspace_id;

  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  VALUES (v_workspace_id, v_actor_id, 'owner');

  INSERT INTO public.workspace_audit_logs (workspace_id, actor_user_id, action, metadata)
  VALUES (v_workspace_id, v_actor_id, 'workspace_created', pg_catalog.jsonb_build_object('slug', v_slug));

  RETURN v_workspace_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.list_workspace_members(p_workspace_id uuid)
RETURNS TABLE (
  user_id uuid,
  display_name text,
  role text,
  joined_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_workspace_member(p_workspace_id) THEN
    RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT wm.user_id, p.display_name, wm.role, wm.joined_at
  FROM public.workspace_members AS wm
  LEFT JOIN public.profiles AS p ON p.id = wm.user_id
  WHERE wm.workspace_id = p_workspace_id
  ORDER BY
    CASE wm.role WHEN 'owner' THEN 0 WHEN 'member' THEN 1 ELSE 2 END,
    wm.joined_at,
    wm.user_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_workspace_details(
  p_workspace_id uuid,
  p_name text,
  p_description text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
  v_actor_role text;
  v_status text;
  v_old_name text;
  v_old_description text;
  v_name text := pg_catalog.btrim(COALESCE(p_name, ''));
  v_description text := NULLIF(pg_catalog.btrim(COALESCE(p_description, '')), '');
  v_changed_fields text[] := ARRAY[]::text[];
BEGIN
  IF v_actor_id IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;

  SELECT w.status, w.name, w.description
  INTO v_status, v_old_name, v_old_description
  FROM public.workspaces AS w
  WHERE w.id = p_workspace_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501'; END IF;

  v_actor_role := private.current_workspace_role(p_workspace_id);
  IF v_actor_role IS DISTINCT FROM 'owner' THEN
    RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501';
  END IF;
  IF v_status <> 'active' THEN RAISE EXCEPTION 'Workspace is archived' USING ERRCODE = '55000'; END IF;
  IF pg_catalog.char_length(v_name) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Invalid workspace name' USING ERRCODE = '22023';
  END IF;
  IF v_description IS NOT NULL AND pg_catalog.char_length(v_description) > 500 THEN
    RAISE EXCEPTION 'Invalid workspace description' USING ERRCODE = '22023';
  END IF;

  IF v_name IS DISTINCT FROM v_old_name THEN v_changed_fields := pg_catalog.array_append(v_changed_fields, 'name'); END IF;
  IF v_description IS DISTINCT FROM v_old_description THEN v_changed_fields := pg_catalog.array_append(v_changed_fields, 'description'); END IF;
  IF pg_catalog.cardinality(v_changed_fields) = 0 THEN RETURN; END IF;

  UPDATE public.workspaces
  SET name = v_name, description = v_description
  WHERE id = p_workspace_id;

  INSERT INTO public.workspace_audit_logs (workspace_id, actor_user_id, action, metadata)
  VALUES (
    p_workspace_id,
    v_actor_id,
    'workspace_updated',
    pg_catalog.jsonb_build_object('changed_fields', pg_catalog.to_jsonb(v_changed_fields))
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.change_workspace_slug(
  p_workspace_id uuid,
  p_slug text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
  v_actor_role text;
  v_status text;
  v_old_slug text;
  v_slug text := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_slug, '')));
BEGIN
  IF v_actor_id IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;

  SELECT w.status, w.slug INTO v_status, v_old_slug
  FROM public.workspaces AS w WHERE w.id = p_workspace_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501'; END IF;

  v_actor_role := private.current_workspace_role(p_workspace_id);
  IF v_actor_role IS DISTINCT FROM 'owner' THEN RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501'; END IF;
  IF v_status <> 'active' THEN RAISE EXCEPTION 'Workspace is archived' USING ERRCODE = '55000'; END IF;
  IF pg_catalog.char_length(v_slug) NOT BETWEEN 3 AND 48
    OR v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
  THEN RAISE EXCEPTION 'Invalid workspace slug' USING ERRCODE = '22023'; END IF;
  IF v_slug IS NOT DISTINCT FROM v_old_slug THEN RETURN; END IF;

  UPDATE public.workspaces SET slug = v_slug WHERE id = p_workspace_id;
  INSERT INTO public.workspace_audit_logs (workspace_id, actor_user_id, action, metadata)
  VALUES (p_workspace_id, v_actor_id, 'workspace_slug_changed',
    pg_catalog.jsonb_build_object('old_slug', v_old_slug, 'new_slug', v_slug));
END;
$function$;

CREATE OR REPLACE FUNCTION public.change_workspace_member_role(
  p_workspace_id uuid,
  p_target_user_id uuid,
  p_new_role text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
  v_actor_role text;
  v_target_role text;
  v_status text;
BEGIN
  IF v_actor_id IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  SELECT w.status INTO v_status FROM public.workspaces AS w WHERE w.id = p_workspace_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501'; END IF;
  v_actor_role := private.current_workspace_role(p_workspace_id);
  IF v_actor_role IS DISTINCT FROM 'owner' THEN RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501'; END IF;
  IF v_status <> 'active' THEN RAISE EXCEPTION 'Workspace is archived' USING ERRCODE = '55000'; END IF;
  IF p_new_role IS NULL OR p_new_role NOT IN ('member', 'viewer') OR p_target_user_id = v_actor_id THEN
    RAISE EXCEPTION 'Invalid role change' USING ERRCODE = '42501';
  END IF;

  SELECT wm.role INTO v_target_role
  FROM public.workspace_members AS wm
  WHERE wm.workspace_id = p_workspace_id AND wm.user_id = p_target_user_id
  FOR UPDATE;
  IF NOT FOUND OR v_target_role = 'owner' THEN RAISE EXCEPTION 'Invalid role change' USING ERRCODE = '42501'; END IF;


  IF v_target_role = p_new_role THEN RETURN; END IF;

  UPDATE public.workspace_members
  SET role = p_new_role
  WHERE workspace_id = p_workspace_id AND user_id = p_target_user_id;

  INSERT INTO public.workspace_audit_logs (workspace_id, actor_user_id, action, target_user_id, metadata)
  VALUES (p_workspace_id, v_actor_id, 'member_role_changed', p_target_user_id,
    pg_catalog.jsonb_build_object('old_role', v_target_role, 'new_role', p_new_role));
END;
$function$;

CREATE OR REPLACE FUNCTION public.remove_workspace_member(
  p_workspace_id uuid,
  p_target_user_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
  v_actor_role text;
  v_target_role text;
  v_status text;
BEGIN
  IF v_actor_id IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  SELECT w.status INTO v_status FROM public.workspaces AS w WHERE w.id = p_workspace_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501'; END IF;
  v_actor_role := private.current_workspace_role(p_workspace_id);
  IF v_actor_role IS DISTINCT FROM 'owner' OR p_target_user_id = v_actor_id THEN
    RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501';
  END IF;
  IF v_status <> 'active' THEN RAISE EXCEPTION 'Workspace is archived' USING ERRCODE = '55000'; END IF;

  SELECT wm.role INTO v_target_role
  FROM public.workspace_members AS wm
  WHERE wm.workspace_id = p_workspace_id AND wm.user_id = p_target_user_id
  FOR UPDATE;
  IF NOT FOUND OR v_target_role = 'owner' THEN RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501'; END IF;

  DELETE FROM public.workspace_members
  WHERE workspace_id = p_workspace_id AND user_id = p_target_user_id;

  INSERT INTO public.workspace_audit_logs (workspace_id, actor_user_id, action, target_user_id, metadata)
  VALUES (p_workspace_id, v_actor_id, 'member_removed', p_target_user_id,
    pg_catalog.jsonb_build_object('removed_role', v_target_role));
END;
$function$;

CREATE OR REPLACE FUNCTION public.transfer_workspace_owner(
  p_workspace_id uuid,
  p_new_owner_user_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
  v_actor_role text;
  v_target_role text;
  v_status text;
BEGIN
  IF v_actor_id IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  SELECT w.status INTO v_status FROM public.workspaces AS w WHERE w.id = p_workspace_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501'; END IF;
  v_actor_role := private.current_workspace_role(p_workspace_id);
  IF v_actor_role IS DISTINCT FROM 'owner' OR p_new_owner_user_id = v_actor_id THEN
    RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501';
  END IF;
  IF v_status <> 'active' THEN RAISE EXCEPTION 'Workspace is archived' USING ERRCODE = '55000'; END IF;

  SELECT wm.role INTO v_target_role
  FROM public.workspace_members AS wm
  WHERE wm.workspace_id = p_workspace_id AND wm.user_id = p_new_owner_user_id
  FOR UPDATE;
  IF NOT FOUND OR v_target_role = 'owner' THEN
    RAISE EXCEPTION 'New owner must be a non-owner member of this Workspace' USING ERRCODE = '42501';
  END IF;

  UPDATE public.workspace_members
  SET role = 'member'
  WHERE workspace_id = p_workspace_id AND user_id = v_actor_id AND role = 'owner';
  IF NOT FOUND THEN RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501'; END IF;

  UPDATE public.workspace_members
  SET role = 'owner'
  WHERE workspace_id = p_workspace_id AND user_id = p_new_owner_user_id;

  INSERT INTO public.workspace_audit_logs (workspace_id, actor_user_id, action, target_user_id, metadata)
  VALUES (p_workspace_id, v_actor_id, 'owner_transferred', p_new_owner_user_id,
    pg_catalog.jsonb_build_object('former_owner_role', 'member'));
END;
$function$;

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
BEGIN
  IF v_actor_id IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  SELECT w.status INTO v_status FROM public.workspaces AS w WHERE w.id = p_workspace_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501'; END IF;
  v_actor_role := private.current_workspace_role(p_workspace_id);
  IF v_actor_role IS DISTINCT FROM 'owner' THEN RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501'; END IF;
  IF v_status <> 'active' THEN RAISE EXCEPTION 'Workspace is not active' USING ERRCODE = '55000'; END IF;

  UPDATE public.workspaces
  SET status = 'archived', archived_at = pg_catalog.now(), archived_by = v_actor_id
  WHERE id = p_workspace_id;

  INSERT INTO public.workspace_audit_logs (workspace_id, actor_user_id, action)
  VALUES (p_workspace_id, v_actor_id, 'workspace_archived');
END;
$function$;

CREATE OR REPLACE FUNCTION public.restore_workspace(p_workspace_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
  v_actor_role text;
  v_status text;
BEGIN
  IF v_actor_id IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  SELECT w.status INTO v_status FROM public.workspaces AS w WHERE w.id = p_workspace_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501'; END IF;
  v_actor_role := private.current_workspace_role(p_workspace_id);
  IF v_actor_role IS DISTINCT FROM 'owner' THEN RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501'; END IF;
  IF v_status <> 'archived' THEN RAISE EXCEPTION 'Workspace is not archived' USING ERRCODE = '55000'; END IF;

  UPDATE public.workspaces
  SET status = 'active', archived_at = NULL, archived_by = NULL
  WHERE id = p_workspace_id;

  INSERT INTO public.workspace_audit_logs (workspace_id, actor_user_id, action)
  VALUES (p_workspace_id, v_actor_id, 'workspace_restored');
END;
$function$;

REVOKE ALL ON FUNCTION public.create_workspace(text, text, text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.list_workspace_members(uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.update_workspace_details(uuid, text, text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.change_workspace_slug(uuid, text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.change_workspace_member_role(uuid, uuid, text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.remove_workspace_member(uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.transfer_workspace_owner(uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.archive_workspace(uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.restore_workspace(uuid) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.create_workspace(text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_workspace_members(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_workspace_details(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.change_workspace_slug(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.change_workspace_member_role(uuid, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_workspace_member(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transfer_workspace_owner(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.archive_workspace(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.restore_workspace(uuid) TO authenticated;
