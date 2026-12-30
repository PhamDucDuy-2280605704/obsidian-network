-- OBSIDIAN NETWORK: WORKSPACE PROJECTS & TASKS
-- Additive migration. No existing Workspace or invitation migration is modified.

CREATE TABLE public.workspace_projects (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces (id) ON DELETE RESTRICT,
  name text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'active',
  due_date date,
  created_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT workspace_projects_name_trimmed_length
    CHECK (name = pg_catalog.btrim(name) AND pg_catalog.char_length(name) BETWEEN 1 AND 120),
  CONSTRAINT workspace_projects_description_trimmed_length
    CHECK (description IS NULL OR (description = pg_catalog.btrim(description) AND pg_catalog.char_length(description) <= 2000)),
  CONSTRAINT workspace_projects_status_values
    CHECK (status IN ('active', 'completed', 'archived')),
  CONSTRAINT workspace_projects_id_workspace_unique
    UNIQUE (id, workspace_id)
);

CREATE INDEX workspace_projects_workspace_status_created_idx
  ON public.workspace_projects (workspace_id, status, created_at DESC);

CREATE TABLE public.workspace_tasks (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  workspace_id uuid NOT NULL,
  project_id uuid NOT NULL,
  title text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'todo',
  priority text NOT NULL DEFAULT 'normal',
  assignee_user_id uuid,
  due_date date,
  position integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  completed_at timestamptz,
  archived_at timestamptz,
  archived_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT workspace_tasks_project_workspace_fk
    FOREIGN KEY (project_id, workspace_id)
    REFERENCES public.workspace_projects (id, workspace_id) ON DELETE RESTRICT,
  CONSTRAINT workspace_tasks_assignee_membership_fk
    FOREIGN KEY (workspace_id, assignee_user_id)
    REFERENCES public.workspace_members (workspace_id, user_id)
    ON DELETE SET NULL (assignee_user_id),
  CONSTRAINT workspace_tasks_title_trimmed_length
    CHECK (title = pg_catalog.btrim(title) AND pg_catalog.char_length(title) BETWEEN 1 AND 160),
  CONSTRAINT workspace_tasks_description_trimmed_length
    CHECK (description IS NULL OR (description = pg_catalog.btrim(description) AND pg_catalog.char_length(description) <= 4000)),
  CONSTRAINT workspace_tasks_status_values
    CHECK (status IN ('todo', 'in_progress', 'blocked', 'done')),
  CONSTRAINT workspace_tasks_priority_values
    CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  CONSTRAINT workspace_tasks_position_range
    CHECK (position BETWEEN 0 AND 100000),
  CONSTRAINT workspace_tasks_completion_state
    CHECK ((status = 'done' AND completed_at IS NOT NULL) OR (status <> 'done' AND completed_at IS NULL)),
  CONSTRAINT workspace_tasks_archive_state
    CHECK ((archived_at IS NULL AND archived_by IS NULL) OR archived_at IS NOT NULL)
);

CREATE INDEX workspace_tasks_workspace_project_status_position_idx
  ON public.workspace_tasks (workspace_id, project_id, status, position, created_at DESC)
  WHERE archived_at IS NULL;
CREATE INDEX workspace_tasks_assignee_workspace_idx
  ON public.workspace_tasks (assignee_user_id, workspace_id)
  WHERE assignee_user_id IS NOT NULL AND archived_at IS NULL;
CREATE INDEX workspace_tasks_workspace_assignee_fk_idx
  ON public.workspace_tasks (workspace_id, assignee_user_id)
  WHERE assignee_user_id IS NOT NULL;
CREATE INDEX workspace_tasks_due_date_idx
  ON public.workspace_tasks (workspace_id, due_date)
  WHERE due_date IS NOT NULL AND archived_at IS NULL;

CREATE OR REPLACE FUNCTION private.set_workspace_project_task_updated_at()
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

CREATE TRIGGER workspace_projects_set_updated_at
BEFORE UPDATE ON public.workspace_projects
FOR EACH ROW EXECUTE FUNCTION private.set_workspace_project_task_updated_at();

CREATE TRIGGER workspace_tasks_set_updated_at
BEFORE UPDATE ON public.workspace_tasks
FOR EACH ROW EXECUTE FUNCTION private.set_workspace_project_task_updated_at();

-- A Viewer is read-only and cannot retain new or stale task assignments.
CREATE OR REPLACE FUNCTION private.clear_task_assignee_when_member_becomes_viewer()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF NEW.role = 'viewer' AND OLD.role IS DISTINCT FROM 'viewer' THEN
    UPDATE public.workspace_tasks
    SET assignee_user_id = NULL, updated_by = auth.uid()
    WHERE workspace_id = NEW.workspace_id AND assignee_user_id = NEW.user_id;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER workspace_members_clear_task_assignee_on_viewer
AFTER UPDATE OF role ON public.workspace_members
FOR EACH ROW EXECUTE FUNCTION private.clear_task_assignee_when_member_becomes_viewer();

ALTER TABLE public.workspace_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_tasks ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.workspace_projects FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE public.workspace_tasks FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.workspace_projects TO authenticated;
GRANT SELECT ON TABLE public.workspace_tasks TO authenticated;

CREATE POLICY workspace_projects_select_for_members
ON public.workspace_projects
FOR SELECT TO authenticated
USING ((SELECT private.is_workspace_member(workspace_id)));

CREATE POLICY workspace_tasks_select_for_members
ON public.workspace_tasks
FOR SELECT TO authenticated
USING ((SELECT private.is_workspace_member(workspace_id)));

REVOKE ALL ON FUNCTION private.set_workspace_project_task_updated_at() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.clear_task_assignee_when_member_becomes_viewer() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.list_workspace_projects(p_workspace_id uuid)
RETURNS TABLE (
  project_id uuid,
  name text,
  description text,
  status text,
  due_date date,
  created_at timestamptz,
  updated_at timestamptz,
  task_count bigint,
  completed_task_count bigint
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
  SELECT p.id, p.name, p.description, p.status, p.due_date, p.created_at, p.updated_at,
         pg_catalog.count(t.id), pg_catalog.count(t.id) FILTER (WHERE t.status = 'done')
  FROM public.workspace_projects AS p
  LEFT JOIN public.workspace_tasks AS t
    ON t.project_id = p.id AND t.workspace_id = p.workspace_id AND t.archived_at IS NULL
  WHERE p.workspace_id = p_workspace_id
  GROUP BY p.id
  ORDER BY CASE p.status WHEN 'active' THEN 0 WHEN 'completed' THEN 1 ELSE 2 END,
           p.created_at DESC, p.id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.list_workspace_tasks(
  p_workspace_id uuid,
  p_project_id uuid,
  p_include_archived boolean DEFAULT false
)
RETURNS TABLE (
  task_id uuid,
  title text,
  description text,
  status text,
  priority text,
  assignee_user_id uuid,
  assignee_display_name text,
  due_date date,
  created_at timestamptz,
  updated_at timestamptz,
  completed_at timestamptz,
  archived_at timestamptz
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
  IF NOT EXISTS (
    SELECT 1 FROM public.workspace_projects AS p
    WHERE p.id = p_project_id AND p.workspace_id = p_workspace_id
  ) THEN
    RAISE EXCEPTION 'Project access denied' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT t.id, t.title, t.description, t.status, t.priority, t.assignee_user_id,
         COALESCE(pr.display_name, ''), t.due_date, t.created_at, t.updated_at, t.completed_at, t.archived_at
  FROM public.workspace_tasks AS t
  LEFT JOIN public.profiles AS pr ON pr.id = t.assignee_user_id
  WHERE t.workspace_id = p_workspace_id
    AND t.project_id = p_project_id
    AND (COALESCE(p_include_archived, false) OR t.archived_at IS NULL)
  ORDER BY CASE WHEN t.archived_at IS NOT NULL THEN 1 ELSE 0 END,
           CASE t.status WHEN 'todo' THEN 0 WHEN 'in_progress' THEN 1 WHEN 'blocked' THEN 2 ELSE 3 END,
           t.position, t.due_date NULLS LAST, t.created_at DESC, t.id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_workspace_project(
  p_workspace_id uuid,
  p_name text,
  p_description text DEFAULT NULL,
  p_due_date date DEFAULT NULL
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
  v_name text := pg_catalog.btrim(COALESCE(p_name, ''));
  v_description text := NULLIF(pg_catalog.btrim(COALESCE(p_description, '')), '');
  v_project_id uuid;
BEGIN
  IF v_actor_id IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  -- Lock order matches existing Workspace administration RPCs: Workspace, then membership.
  SELECT w.status INTO v_workspace_status FROM public.workspaces AS w
  WHERE w.id = p_workspace_id FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501'; END IF;
  SELECT wm.role INTO v_actor_role FROM public.workspace_members AS wm
  WHERE wm.workspace_id = p_workspace_id AND wm.user_id = v_actor_id FOR SHARE;
  IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'member') THEN
    RAISE EXCEPTION 'Workspace write access denied' USING ERRCODE = '42501';
  END IF;
  -- Check lifecycle only after membership is proven; otherwise this would leak archived state.
  IF v_workspace_status <> 'active' THEN RAISE EXCEPTION 'Workspace is archived' USING ERRCODE = '55000'; END IF;
  IF pg_catalog.char_length(v_name) NOT BETWEEN 1 AND 120
    OR (v_description IS NOT NULL AND pg_catalog.char_length(v_description) > 2000)
  THEN RAISE EXCEPTION 'Invalid project details' USING ERRCODE = '22023'; END IF;

  INSERT INTO public.workspace_projects (workspace_id, name, description, due_date, created_by, updated_by)
  VALUES (p_workspace_id, v_name, v_description, p_due_date, v_actor_id, v_actor_id)
  RETURNING id INTO v_project_id;
  RETURN v_project_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_workspace_project(
  p_workspace_id uuid,
  p_project_id uuid,
  p_name text,
  p_description text DEFAULT NULL,
  p_due_date date DEFAULT NULL,
  p_status text DEFAULT 'active'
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
  v_project_status text;
  v_name text := pg_catalog.btrim(COALESCE(p_name, ''));
  v_description text := NULLIF(pg_catalog.btrim(COALESCE(p_description, '')), '');
BEGIN
  IF v_actor_id IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  -- Lock order matches existing Workspace administration RPCs: Workspace, then membership.
  SELECT w.status INTO v_workspace_status FROM public.workspaces AS w
  WHERE w.id = p_workspace_id FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501'; END IF;
  SELECT wm.role INTO v_actor_role FROM public.workspace_members AS wm
  WHERE wm.workspace_id = p_workspace_id AND wm.user_id = v_actor_id FOR SHARE;
  IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'member') THEN
    RAISE EXCEPTION 'Workspace write access denied' USING ERRCODE = '42501';
  END IF;
  -- Check lifecycle only after membership is proven; otherwise this would leak archived state.
  IF v_workspace_status <> 'active' THEN RAISE EXCEPTION 'Workspace is archived' USING ERRCODE = '55000'; END IF;
  IF p_status IS NULL OR p_status NOT IN ('active', 'completed', 'archived')
    OR pg_catalog.char_length(v_name) NOT BETWEEN 1 AND 120
    OR (v_description IS NOT NULL AND pg_catalog.char_length(v_description) > 2000)
  THEN RAISE EXCEPTION 'Invalid project details' USING ERRCODE = '22023'; END IF;

  SELECT p.status INTO v_project_status FROM public.workspace_projects AS p
  WHERE p.id = p_project_id AND p.workspace_id = p_workspace_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Project access denied' USING ERRCODE = '42501'; END IF;
  IF (p_status = 'archived' OR v_project_status = 'archived') AND v_actor_role <> 'owner' THEN
    RAISE EXCEPTION 'Only Workspace Owner can archive or reopen a project' USING ERRCODE = '42501';
  END IF;

  UPDATE public.workspace_projects
  SET name = v_name, description = v_description, due_date = p_due_date,
      status = p_status, updated_by = v_actor_id
  WHERE id = p_project_id AND workspace_id = p_workspace_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_workspace_task(
  p_workspace_id uuid,
  p_project_id uuid,
  p_title text,
  p_description text DEFAULT NULL,
  p_priority text DEFAULT 'normal',
  p_assignee_user_id uuid DEFAULT NULL,
  p_due_date date DEFAULT NULL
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
  v_project_status text;
  v_title text := pg_catalog.btrim(COALESCE(p_title, ''));
  v_description text := NULLIF(pg_catalog.btrim(COALESCE(p_description, '')), '');
  v_task_id uuid;
BEGIN
  IF v_actor_id IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  -- Lock order matches existing Workspace administration RPCs: Workspace, then membership.
  SELECT w.status INTO v_workspace_status FROM public.workspaces AS w
  WHERE w.id = p_workspace_id FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501'; END IF;
  SELECT wm.role INTO v_actor_role FROM public.workspace_members AS wm
  WHERE wm.workspace_id = p_workspace_id AND wm.user_id = v_actor_id FOR SHARE;
  IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'member') THEN
    RAISE EXCEPTION 'Workspace write access denied' USING ERRCODE = '42501';
  END IF;
  -- Check lifecycle only after membership is proven; otherwise this would leak archived state.
  IF v_workspace_status <> 'active' THEN RAISE EXCEPTION 'Workspace is archived' USING ERRCODE = '55000'; END IF;
  SELECT p.status INTO v_project_status FROM public.workspace_projects AS p
  WHERE p.id = p_project_id AND p.workspace_id = p_workspace_id FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Project access denied' USING ERRCODE = '42501'; END IF;
  IF v_project_status <> 'active' THEN RAISE EXCEPTION 'Project is not active' USING ERRCODE = '55000'; END IF;
  IF pg_catalog.char_length(v_title) NOT BETWEEN 1 AND 160
    OR (v_description IS NOT NULL AND pg_catalog.char_length(v_description) > 4000)
    OR p_priority IS NULL OR p_priority NOT IN ('low', 'normal', 'high', 'urgent')
  THEN RAISE EXCEPTION 'Invalid task details' USING ERRCODE = '22023'; END IF;
  IF p_assignee_user_id IS NOT NULL THEN
    PERFORM 1 FROM public.workspace_members AS wm
    WHERE wm.workspace_id = p_workspace_id AND wm.user_id = p_assignee_user_id
      AND wm.role IN ('owner', 'member') FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Assignee must be a Workspace Owner or Member' USING ERRCODE = '42501'; END IF;
  END IF;

  INSERT INTO public.workspace_tasks (
    workspace_id, project_id, title, description, priority, assignee_user_id,
    due_date, created_by, updated_by
  ) VALUES (
    p_workspace_id, p_project_id, v_title, v_description, p_priority, p_assignee_user_id,
    p_due_date, v_actor_id, v_actor_id
  ) RETURNING id INTO v_task_id;
  RETURN v_task_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_workspace_task(
  p_workspace_id uuid,
  p_task_id uuid,
  p_title text,
  p_description text,
  p_status text,
  p_priority text,
  p_assignee_user_id uuid,
  p_due_date date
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
  v_project_id uuid;
  v_project_status text;
  v_current_completed_at timestamptz;
  v_title text := pg_catalog.btrim(COALESCE(p_title, ''));
  v_description text := NULLIF(pg_catalog.btrim(COALESCE(p_description, '')), '');
BEGIN
  IF v_actor_id IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  -- Lock order matches existing Workspace administration RPCs: Workspace, then membership.
  SELECT w.status INTO v_workspace_status FROM public.workspaces AS w
  WHERE w.id = p_workspace_id FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501'; END IF;
  SELECT wm.role INTO v_actor_role FROM public.workspace_members AS wm
  WHERE wm.workspace_id = p_workspace_id AND wm.user_id = v_actor_id FOR SHARE;
  IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'member') THEN
    RAISE EXCEPTION 'Workspace write access denied' USING ERRCODE = '42501';
  END IF;
  -- Check lifecycle only after membership is proven; otherwise this would leak archived state.
  IF v_workspace_status <> 'active' THEN RAISE EXCEPTION 'Workspace is archived' USING ERRCODE = '55000'; END IF;

  IF p_assignee_user_id IS NOT NULL THEN
    PERFORM 1 FROM public.workspace_members AS wm
    WHERE wm.workspace_id = p_workspace_id AND wm.user_id = p_assignee_user_id
      AND wm.role IN ('owner', 'member') FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Assignee must be a Workspace Owner or Member' USING ERRCODE = '42501'; END IF;
  END IF;

  SELECT t.project_id, t.completed_at
  INTO v_project_id, v_current_completed_at
  FROM public.workspace_tasks AS t
  WHERE t.id = p_task_id AND t.workspace_id = p_workspace_id AND t.archived_at IS NULL
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Task access denied' USING ERRCODE = '42501'; END IF;
  SELECT p.status INTO v_project_status
  FROM public.workspace_projects AS p
  WHERE p.id = v_project_id AND p.workspace_id = p_workspace_id
  FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Project access denied' USING ERRCODE = '42501'; END IF;
  IF v_project_status <> 'active' THEN RAISE EXCEPTION 'Project is not active' USING ERRCODE = '55000'; END IF;
  IF pg_catalog.char_length(v_title) NOT BETWEEN 1 AND 160
    OR (v_description IS NOT NULL AND pg_catalog.char_length(v_description) > 4000)
    OR p_status IS NULL OR p_status NOT IN ('todo', 'in_progress', 'blocked', 'done')
    OR p_priority IS NULL OR p_priority NOT IN ('low', 'normal', 'high', 'urgent')
  THEN RAISE EXCEPTION 'Invalid task details' USING ERRCODE = '22023'; END IF;
  UPDATE public.workspace_tasks
  SET title = v_title, description = v_description, status = p_status, priority = p_priority,
      assignee_user_id = p_assignee_user_id, due_date = p_due_date,
      completed_at = CASE
        WHEN p_status = 'done' THEN COALESCE(v_current_completed_at, pg_catalog.now())
        ELSE NULL
      END,
      updated_by = v_actor_id
  WHERE id = p_task_id AND workspace_id = p_workspace_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.archive_workspace_task(
  p_workspace_id uuid,
  p_task_id uuid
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
  v_project_id uuid;
  v_project_status text;
BEGIN
  IF v_actor_id IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  -- Lock order matches existing Workspace administration RPCs: Workspace, then membership.
  SELECT w.status INTO v_workspace_status FROM public.workspaces AS w
  WHERE w.id = p_workspace_id FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501'; END IF;
  SELECT wm.role INTO v_actor_role FROM public.workspace_members AS wm
  WHERE wm.workspace_id = p_workspace_id AND wm.user_id = v_actor_id FOR SHARE;
  IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'member') THEN
    RAISE EXCEPTION 'Workspace write access denied' USING ERRCODE = '42501';
  END IF;
  -- Check lifecycle only after membership is proven; otherwise this would leak archived state.
  IF v_workspace_status <> 'active' THEN RAISE EXCEPTION 'Workspace is archived' USING ERRCODE = '55000'; END IF;

  SELECT t.project_id INTO v_project_id
  FROM public.workspace_tasks AS t
  WHERE t.id = p_task_id AND t.workspace_id = p_workspace_id AND t.archived_at IS NULL
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Task access denied' USING ERRCODE = '42501'; END IF;
  SELECT p.status INTO v_project_status
  FROM public.workspace_projects AS p
  WHERE p.id = v_project_id AND p.workspace_id = p_workspace_id
  FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Project access denied' USING ERRCODE = '42501'; END IF;
  IF v_project_status <> 'active' THEN RAISE EXCEPTION 'Project is not active' USING ERRCODE = '55000'; END IF;

  UPDATE public.workspace_tasks
  SET archived_at = pg_catalog.now(), archived_by = v_actor_id, assignee_user_id = NULL, updated_by = v_actor_id
  WHERE id = p_task_id AND workspace_id = p_workspace_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.restore_workspace_task(
  p_workspace_id uuid,
  p_task_id uuid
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
  v_project_id uuid;
  v_project_status text;
BEGIN
  IF v_actor_id IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  -- Lock order matches existing Workspace administration RPCs: Workspace, then membership.
  SELECT w.status INTO v_workspace_status FROM public.workspaces AS w
  WHERE w.id = p_workspace_id FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501'; END IF;
  SELECT wm.role INTO v_actor_role FROM public.workspace_members AS wm
  WHERE wm.workspace_id = p_workspace_id AND wm.user_id = v_actor_id FOR SHARE;
  IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'member') THEN
    RAISE EXCEPTION 'Workspace write access denied' USING ERRCODE = '42501';
  END IF;
  -- Check lifecycle only after membership is proven; otherwise this would leak archived state.
  IF v_workspace_status <> 'active' THEN RAISE EXCEPTION 'Workspace is archived' USING ERRCODE = '55000'; END IF;

  SELECT t.project_id INTO v_project_id
  FROM public.workspace_tasks AS t
  WHERE t.id = p_task_id AND t.workspace_id = p_workspace_id AND t.archived_at IS NOT NULL
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Archived Task not found' USING ERRCODE = '42501'; END IF;
  SELECT p.status INTO v_project_status
  FROM public.workspace_projects AS p
  WHERE p.id = v_project_id AND p.workspace_id = p_workspace_id
  FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Project access denied' USING ERRCODE = '42501'; END IF;
  IF v_project_status <> 'active' THEN RAISE EXCEPTION 'Project is not active' USING ERRCODE = '55000'; END IF;

  UPDATE public.workspace_tasks
  SET archived_at = NULL, archived_by = NULL, updated_by = v_actor_id
  WHERE id = p_task_id AND workspace_id = p_workspace_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.list_workspace_projects(uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.list_workspace_tasks(uuid, uuid, boolean) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.create_workspace_project(uuid, text, text, date) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.update_workspace_project(uuid, uuid, text, text, date, text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.create_workspace_task(uuid, uuid, text, text, text, uuid, date) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.update_workspace_task(uuid, uuid, text, text, text, text, uuid, date) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.archive_workspace_task(uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.restore_workspace_task(uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.list_workspace_projects(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_workspace_tasks(uuid, uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_workspace_project(uuid, text, text, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_workspace_project(uuid, uuid, text, text, date, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_workspace_task(uuid, uuid, text, text, text, uuid, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_workspace_task(uuid, uuid, text, text, text, text, uuid, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.archive_workspace_task(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.restore_workspace_task(uuid, uuid) TO authenticated;
