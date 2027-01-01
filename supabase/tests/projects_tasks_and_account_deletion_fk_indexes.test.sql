BEGIN;
SELECT plan(8);

SELECT ok(
  to_regclass('public.account_deletion_requests_user_id_idx') IS NOT NULL
  AND pg_get_indexdef('public.account_deletion_requests_user_id_idx'::regclass) LIKE '%(user_id)%',
  'account_deletion_requests.user_id has a full supporting index'
);

SELECT ok(
  to_regclass('public.workspace_projects_created_by_idx') IS NOT NULL
  AND pg_get_indexdef('public.workspace_projects_created_by_idx'::regclass) LIKE '%(created_by)%',
  'workspace_projects.created_by has a supporting index'
);

SELECT ok(
  to_regclass('public.workspace_projects_updated_by_idx') IS NOT NULL
  AND pg_get_indexdef('public.workspace_projects_updated_by_idx'::regclass) LIKE '%(updated_by)%',
  'workspace_projects.updated_by has a supporting index'
);

SELECT ok(
  to_regclass('public.workspace_tasks_archived_by_idx') IS NOT NULL
  AND pg_get_indexdef('public.workspace_tasks_archived_by_idx'::regclass) LIKE '%(archived_by)%',
  'workspace_tasks.archived_by has a supporting index'
);

SELECT ok(
  to_regclass('public.workspace_tasks_created_by_idx') IS NOT NULL
  AND pg_get_indexdef('public.workspace_tasks_created_by_idx'::regclass) LIKE '%(created_by)%',
  'workspace_tasks.created_by has a supporting index'
);

SELECT ok(
  to_regclass('public.workspace_tasks_project_workspace_fk_idx') IS NOT NULL
  AND pg_get_indexdef('public.workspace_tasks_project_workspace_fk_idx'::regclass) LIKE '%(project_id, workspace_id)%',
  'workspace_tasks(project_id, workspace_id) has a composite supporting index'
);

SELECT ok(
  to_regclass('public.workspace_tasks_updated_by_idx') IS NOT NULL
  AND pg_get_indexdef('public.workspace_tasks_updated_by_idx'::regclass) LIKE '%(updated_by)%',
  'workspace_tasks.updated_by has a supporting index'
);

SELECT ok(
  to_regclass('public.workspace_tasks_workspace_assignee_fk_idx') IS NOT NULL
  AND pg_get_indexdef('public.workspace_tasks_workspace_assignee_fk_idx'::regclass)
    LIKE '%(workspace_id, assignee_user_id)%WHERE (assignee_user_id IS NOT NULL)%',
  'nullable workspace_tasks.assignee_user_id FK remains covered by its non-null partial index'
);

SELECT * FROM finish();
ROLLBACK;
