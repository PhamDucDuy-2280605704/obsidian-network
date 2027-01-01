-- OBSIDIAN NETWORK: additive supporting indexes for remaining public foreign keys.
-- Hosted applied migration: 20261231234246_projects_tasks_and_account_deletion_fk_indexes
-- Scope: CREATE INDEX only. No rows, grants, RLS policies, functions, or Auth settings change.
-- The partial unique index on account_deletion_requests(user_id) only covers open states;
-- this full index also supports references to closed deletion requests.

CREATE INDEX IF NOT EXISTS account_deletion_requests_user_id_idx
  ON public.account_deletion_requests (user_id);

CREATE INDEX IF NOT EXISTS workspace_projects_created_by_idx
  ON public.workspace_projects (created_by);

CREATE INDEX IF NOT EXISTS workspace_projects_updated_by_idx
  ON public.workspace_projects (updated_by);

CREATE INDEX IF NOT EXISTS workspace_tasks_archived_by_idx
  ON public.workspace_tasks (archived_by);

CREATE INDEX IF NOT EXISTS workspace_tasks_created_by_idx
  ON public.workspace_tasks (created_by);

CREATE INDEX IF NOT EXISTS workspace_tasks_project_workspace_fk_idx
  ON public.workspace_tasks (project_id, workspace_id);

CREATE INDEX IF NOT EXISTS workspace_tasks_updated_by_idx
  ON public.workspace_tasks (updated_by);
