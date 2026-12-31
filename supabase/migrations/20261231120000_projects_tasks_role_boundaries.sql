-- OBSIDIAN NETWORK — Projects & Tasks role boundaries and completion lifecycle.
-- Additive hardening migration. Does not modify or apply any older migration.
-- Owner = Workspace Owner. Member = contributor. Viewer = read-only.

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
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT w.status INTO v_workspace_status
  FROM public.workspaces AS w
  WHERE w.id = p_workspace_id
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501';
  END IF;

  SELECT wm.role INTO v_actor_role
  FROM public.workspace_members AS wm
  WHERE wm.workspace_id = p_workspace_id AND wm.user_id = v_actor_id
  FOR SHARE;
  IF v_actor_role IS DISTINCT FROM 'owner' THEN
    RAISE EXCEPTION 'Only Workspace Owner can create a Project' USING ERRCODE = '42501';
  END IF;

  IF v_workspace_status <> 'active' THEN
    RAISE EXCEPTION 'Workspace is archived' USING ERRCODE = '55000';
  END IF;
  IF pg_catalog.char_length(v_name) NOT BETWEEN 1 AND 120
    OR (v_description IS NOT NULL AND pg_catalog.char_length(v_description) > 2000)
  THEN
    RAISE EXCEPTION 'Invalid project details' USING ERRCODE = '22023';
  END IF;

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
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT w.status INTO v_workspace_status
  FROM public.workspaces AS w
  WHERE w.id = p_workspace_id
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501';
  END IF;

  SELECT wm.role INTO v_actor_role
  FROM public.workspace_members AS wm
  WHERE wm.workspace_id = p_workspace_id AND wm.user_id = v_actor_id
  FOR SHARE;
  IF v_actor_role IS DISTINCT FROM 'owner' THEN
    RAISE EXCEPTION 'Only Workspace Owner can manage Project settings' USING ERRCODE = '42501';
  END IF;

  IF v_workspace_status <> 'active' THEN
    RAISE EXCEPTION 'Workspace is archived' USING ERRCODE = '55000';
  END IF;
  IF p_status IS NULL OR p_status NOT IN ('active', 'completed', 'archived')
    OR pg_catalog.char_length(v_name) NOT BETWEEN 1 AND 120
    OR (v_description IS NOT NULL AND pg_catalog.char_length(v_description) > 2000)
  THEN
    RAISE EXCEPTION 'Invalid project details' USING ERRCODE = '22023';
  END IF;

  SELECT p.status INTO v_project_status
  FROM public.workspace_projects AS p
  WHERE p.id = p_project_id AND p.workspace_id = p_workspace_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Project access denied' USING ERRCODE = '42501';
  END IF;
  IF v_project_status = 'archived' AND p_status <> 'active' THEN
    RAISE EXCEPTION 'Archived Project must be reopened before changing status' USING ERRCODE = '55000';
  END IF;

  -- Completing a Project is a separate decision from archiving it. Do not allow
  -- completion while any visible Task is still open or blocked.
  IF p_status = 'completed' AND EXISTS (
    SELECT 1
    FROM public.workspace_tasks AS t
    WHERE t.workspace_id = p_workspace_id
      AND t.project_id = p_project_id
      AND t.archived_at IS NULL
      AND t.status <> 'done'
  ) THEN
    RAISE EXCEPTION 'Project has unfinished tasks' USING ERRCODE = '55000';
  END IF;

  UPDATE public.workspace_projects
  SET name = v_name,
      description = v_description,
      due_date = p_due_date,
      status = p_status,
      updated_by = v_actor_id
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
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT w.status INTO v_workspace_status
  FROM public.workspaces AS w
  WHERE w.id = p_workspace_id
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501';
  END IF;

  SELECT wm.role INTO v_actor_role
  FROM public.workspace_members AS wm
  WHERE wm.workspace_id = p_workspace_id AND wm.user_id = v_actor_id
  FOR SHARE;
  IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'member') THEN
    RAISE EXCEPTION 'Workspace write access denied' USING ERRCODE = '42501';
  END IF;

  IF v_workspace_status <> 'active' THEN
    RAISE EXCEPTION 'Workspace is archived' USING ERRCODE = '55000';
  END IF;

  SELECT p.status INTO v_project_status
  FROM public.workspace_projects AS p
  WHERE p.id = p_project_id AND p.workspace_id = p_workspace_id
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Project access denied' USING ERRCODE = '42501';
  END IF;
  IF v_project_status <> 'active' THEN
    RAISE EXCEPTION 'Project is not active' USING ERRCODE = '55000';
  END IF;

  IF pg_catalog.char_length(v_title) NOT BETWEEN 1 AND 160
    OR (v_description IS NOT NULL AND pg_catalog.char_length(v_description) > 4000)
    OR p_priority IS NULL OR p_priority NOT IN ('low', 'normal', 'high', 'urgent')
  THEN
    RAISE EXCEPTION 'Invalid task details' USING ERRCODE = '22023';
  END IF;

  -- Members may create a task for themselves, but may not distribute work,
  -- change priority, or set deadlines on behalf of the Project Owner.
  IF v_actor_role = 'member' AND (
    p_assignee_user_id IS DISTINCT FROM v_actor_id
    OR p_priority IS DISTINCT FROM 'normal'
    OR p_due_date IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Members can create only self-assigned standard Tasks; Owner manages assignment, priority and due dates' USING ERRCODE = '42501';
  END IF;

  IF p_assignee_user_id IS NOT NULL THEN
    PERFORM 1
    FROM public.workspace_members AS wm
    WHERE wm.workspace_id = p_workspace_id
      AND wm.user_id = p_assignee_user_id
      AND wm.role IN ('owner', 'member')
    FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Assignee must be a Workspace Owner or Member' USING ERRCODE = '42501';
    END IF;
  END IF;

  INSERT INTO public.workspace_tasks (
    workspace_id, project_id, title, description, priority, assignee_user_id,
    due_date, created_by, updated_by
  ) VALUES (
    p_workspace_id, p_project_id, v_title, v_description, p_priority, p_assignee_user_id,
    p_due_date, v_actor_id, v_actor_id
  )
  RETURNING id INTO v_task_id;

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
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT w.status INTO v_workspace_status
  FROM public.workspaces AS w
  WHERE w.id = p_workspace_id
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501';
  END IF;

  SELECT wm.role INTO v_actor_role
  FROM public.workspace_members AS wm
  WHERE wm.workspace_id = p_workspace_id AND wm.user_id = v_actor_id
  FOR SHARE;
  IF v_actor_role IS DISTINCT FROM 'owner' THEN
    RAISE EXCEPTION 'Only Workspace Owner can edit Task details' USING ERRCODE = '42501';
  END IF;

  IF v_workspace_status <> 'active' THEN
    RAISE EXCEPTION 'Workspace is archived' USING ERRCODE = '55000';
  END IF;

  IF p_assignee_user_id IS NOT NULL THEN
    PERFORM 1
    FROM public.workspace_members AS wm
    WHERE wm.workspace_id = p_workspace_id
      AND wm.user_id = p_assignee_user_id
      AND wm.role IN ('owner', 'member')
    FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Assignee must be a Workspace Owner or Member' USING ERRCODE = '42501';
    END IF;
  END IF;

  SELECT t.project_id, t.completed_at
  INTO v_project_id, v_current_completed_at
  FROM public.workspace_tasks AS t
  WHERE t.id = p_task_id AND t.workspace_id = p_workspace_id AND t.archived_at IS NULL
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Task access denied' USING ERRCODE = '42501';
  END IF;

  SELECT p.status INTO v_project_status
  FROM public.workspace_projects AS p
  WHERE p.id = v_project_id AND p.workspace_id = p_workspace_id
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Project access denied' USING ERRCODE = '42501';
  END IF;
  IF v_project_status <> 'active' THEN
    RAISE EXCEPTION 'Project is not active' USING ERRCODE = '55000';
  END IF;

  IF pg_catalog.char_length(v_title) NOT BETWEEN 1 AND 160
    OR (v_description IS NOT NULL AND pg_catalog.char_length(v_description) > 4000)
    OR p_status IS NULL OR p_status NOT IN ('todo', 'in_progress', 'blocked', 'done')
    OR p_priority IS NULL OR p_priority NOT IN ('low', 'normal', 'high', 'urgent')
  THEN
    RAISE EXCEPTION 'Invalid task details' USING ERRCODE = '22023';
  END IF;

  UPDATE public.workspace_tasks
  SET title = v_title,
      description = v_description,
      status = p_status,
      priority = p_priority,
      assignee_user_id = p_assignee_user_id,
      due_date = p_due_date,
      completed_at = CASE
        WHEN p_status = 'done' THEN COALESCE(v_current_completed_at, pg_catalog.now())
        ELSE NULL
      END,
      updated_by = v_actor_id
  WHERE id = p_task_id AND workspace_id = p_workspace_id;
END;
$function$;

-- Members can update only the progress state of a task assigned to themselves.
-- They cannot edit its title, description, priority, assignee or deadline.
CREATE OR REPLACE FUNCTION public.update_workspace_task_progress(
  p_workspace_id uuid,
  p_task_id uuid,
  p_status text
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
  v_assignee_user_id uuid;
  v_current_completed_at timestamptz;
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT w.status INTO v_workspace_status
  FROM public.workspaces AS w
  WHERE w.id = p_workspace_id
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501';
  END IF;

  SELECT wm.role INTO v_actor_role
  FROM public.workspace_members AS wm
  WHERE wm.workspace_id = p_workspace_id AND wm.user_id = v_actor_id
  FOR SHARE;
  IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'member') THEN
    RAISE EXCEPTION 'Workspace write access denied' USING ERRCODE = '42501';
  END IF;

  IF v_workspace_status <> 'active' THEN
    RAISE EXCEPTION 'Workspace is archived' USING ERRCODE = '55000';
  END IF;
  IF p_status IS NULL OR p_status NOT IN ('todo', 'in_progress', 'blocked', 'done') THEN
    RAISE EXCEPTION 'Invalid task status' USING ERRCODE = '22023';
  END IF;

  SELECT t.project_id, t.assignee_user_id, t.completed_at
  INTO v_project_id, v_assignee_user_id, v_current_completed_at
  FROM public.workspace_tasks AS t
  WHERE t.id = p_task_id
    AND t.workspace_id = p_workspace_id
    AND t.archived_at IS NULL
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Task access denied' USING ERRCODE = '42501';
  END IF;

  IF v_actor_role = 'member' AND v_assignee_user_id IS DISTINCT FROM v_actor_id THEN
    RAISE EXCEPTION 'Members can update progress only on Tasks assigned to themselves' USING ERRCODE = '42501';
  END IF;

  SELECT p.status INTO v_project_status
  FROM public.workspace_projects AS p
  WHERE p.id = v_project_id AND p.workspace_id = p_workspace_id
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Project access denied' USING ERRCODE = '42501';
  END IF;
  IF v_project_status <> 'active' THEN
    RAISE EXCEPTION 'Project is not active' USING ERRCODE = '55000';
  END IF;

  UPDATE public.workspace_tasks
  SET status = p_status,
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
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT w.status INTO v_workspace_status
  FROM public.workspaces AS w
  WHERE w.id = p_workspace_id
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501';
  END IF;

  SELECT wm.role INTO v_actor_role
  FROM public.workspace_members AS wm
  WHERE wm.workspace_id = p_workspace_id AND wm.user_id = v_actor_id
  FOR SHARE;
  IF v_actor_role IS DISTINCT FROM 'owner' THEN
    RAISE EXCEPTION 'Only Workspace Owner can archive a Task' USING ERRCODE = '42501';
  END IF;

  IF v_workspace_status <> 'active' THEN
    RAISE EXCEPTION 'Workspace is archived' USING ERRCODE = '55000';
  END IF;

  SELECT t.project_id INTO v_project_id
  FROM public.workspace_tasks AS t
  WHERE t.id = p_task_id AND t.workspace_id = p_workspace_id AND t.archived_at IS NULL
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Task access denied' USING ERRCODE = '42501';
  END IF;

  SELECT p.status INTO v_project_status
  FROM public.workspace_projects AS p
  WHERE p.id = v_project_id AND p.workspace_id = p_workspace_id
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Project access denied' USING ERRCODE = '42501';
  END IF;
  IF v_project_status <> 'active' THEN
    RAISE EXCEPTION 'Project is not active' USING ERRCODE = '55000';
  END IF;

  UPDATE public.workspace_tasks
  SET archived_at = pg_catalog.now(),
      archived_by = v_actor_id,
      updated_by = v_actor_id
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
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT w.status INTO v_workspace_status
  FROM public.workspaces AS w
  WHERE w.id = p_workspace_id
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501';
  END IF;

  SELECT wm.role INTO v_actor_role
  FROM public.workspace_members AS wm
  WHERE wm.workspace_id = p_workspace_id AND wm.user_id = v_actor_id
  FOR SHARE;
  IF v_actor_role IS DISTINCT FROM 'owner' THEN
    RAISE EXCEPTION 'Only Workspace Owner can restore a Task' USING ERRCODE = '42501';
  END IF;

  IF v_workspace_status <> 'active' THEN
    RAISE EXCEPTION 'Workspace is archived' USING ERRCODE = '55000';
  END IF;

  SELECT t.project_id INTO v_project_id
  FROM public.workspace_tasks AS t
  WHERE t.id = p_task_id AND t.workspace_id = p_workspace_id AND t.archived_at IS NOT NULL
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Archived Task not found' USING ERRCODE = '42501';
  END IF;

  SELECT p.status INTO v_project_status
  FROM public.workspace_projects AS p
  WHERE p.id = v_project_id AND p.workspace_id = p_workspace_id
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Project access denied' USING ERRCODE = '42501';
  END IF;
  IF v_project_status <> 'active' THEN
    RAISE EXCEPTION 'Project is not active' USING ERRCODE = '55000';
  END IF;

  UPDATE public.workspace_tasks
  SET archived_at = NULL,
      archived_by = NULL,
      updated_by = v_actor_id
  WHERE id = p_task_id AND workspace_id = p_workspace_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_workspace_project(uuid, text, text, date) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.update_workspace_project(uuid, uuid, text, text, date, text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.create_workspace_task(uuid, uuid, text, text, text, uuid, date) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.update_workspace_task(uuid, uuid, text, text, text, text, uuid, date) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.update_workspace_task_progress(uuid, uuid, text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.archive_workspace_task(uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.restore_workspace_task(uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.create_workspace_project(uuid, text, text, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_workspace_project(uuid, uuid, text, text, date, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_workspace_task(uuid, uuid, text, text, text, uuid, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_workspace_task(uuid, uuid, text, text, text, text, uuid, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_workspace_task_progress(uuid, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.archive_workspace_task(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.restore_workspace_task(uuid, uuid) TO authenticated;
