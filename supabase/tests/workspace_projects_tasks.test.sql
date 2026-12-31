-- OBSIDIAN NETWORK: WORKSPACE PROJECTS & TASKS pgTAP acceptance
BEGIN;
SELECT no_plan();

INSERT INTO auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
VALUES
  ('42000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'tasks-owner-a@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
  ('42000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'tasks-member-a@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
  ('42000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'tasks-viewer-a@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
  ('42000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'tasks-owner-b@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()),
  ('42000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'tasks-outsider@example.test', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now());

-- Create two independent workspaces through their supported RPCs.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000001', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT pg_catalog.set_config('test.workspace_a', public.create_workspace('Tasks Workspace A', 'tasks-workspace-a', NULL)::text, true);
RESET ROLE;

SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000004', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
SELECT pg_catalog.set_config('test.workspace_b', public.create_workspace('Tasks Workspace B', 'tasks-workspace-b', NULL)::text, true);
RESET ROLE;

INSERT INTO public.workspace_members (workspace_id, user_id, role)
VALUES
  (pg_catalog.current_setting('test.workspace_a')::uuid, '42000000-0000-4000-8000-000000000002', 'member'),
  (pg_catalog.current_setting('test.workspace_a')::uuid, '42000000-0000-4000-8000-000000000003', 'viewer');
SET CONSTRAINTS ALL IMMEDIATE;
SET CONSTRAINTS ALL DEFERRED;

SELECT ok(
  pg_catalog.has_table_privilege('authenticated', 'public.workspace_projects', 'SELECT')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'public.workspace_projects', 'INSERT,UPDATE,DELETE')
  AND pg_catalog.has_table_privilege('authenticated', 'public.workspace_tasks', 'SELECT')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'public.workspace_tasks', 'INSERT,UPDATE,DELETE'),
  'authenticated has SELECT only; all project/task writes are RPC-only'
);
SELECT ok(
  NOT pg_catalog.has_table_privilege('anon', 'public.workspace_projects', 'SELECT')
  AND NOT pg_catalog.has_table_privilege('anon', 'public.workspace_tasks', 'SELECT')
  AND NOT pg_catalog.has_table_privilege('service_role', 'public.workspace_projects', 'SELECT')
  AND NOT pg_catalog.has_table_privilege('service_role', 'public.workspace_tasks', 'SELECT'),
  'anon and service_role cannot read Project/Task tables directly'
);
SELECT ok(
  (SELECT c.relrowsecurity FROM pg_catalog.pg_class AS c WHERE c.oid = 'public.workspace_projects'::pg_catalog.regclass)
  AND (SELECT c.relrowsecurity FROM pg_catalog.pg_class AS c WHERE c.oid = 'public.workspace_tasks'::pg_catalog.regclass),
  'RLS is enabled on both project and task tables'
);
SELECT ok(
  pg_catalog.has_function_privilege('authenticated', 'public.list_workspace_projects(uuid)', 'EXECUTE')
  AND pg_catalog.has_function_privilege('authenticated', 'public.list_workspace_tasks(uuid,uuid,boolean)', 'EXECUTE')
  AND pg_catalog.has_function_privilege('authenticated', 'public.create_workspace_project(uuid,text,text,date)', 'EXECUTE')
  AND pg_catalog.has_function_privilege('authenticated', 'public.update_workspace_project(uuid,uuid,text,text,date,text)', 'EXECUTE')
  AND pg_catalog.has_function_privilege('authenticated', 'public.create_workspace_task(uuid,uuid,text,text,text,uuid,date)', 'EXECUTE')
  AND pg_catalog.has_function_privilege('authenticated', 'public.update_workspace_task(uuid,uuid,text,text,text,text,uuid,date)', 'EXECUTE')
  AND pg_catalog.has_function_privilege('authenticated', 'public.update_workspace_task_progress(uuid,uuid,text)', 'EXECUTE')
  AND pg_catalog.has_function_privilege('authenticated', 'public.archive_workspace_task(uuid,uuid)', 'EXECUTE')
  AND pg_catalog.has_function_privilege('authenticated', 'public.restore_workspace_task(uuid,uuid)', 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('anon', 'public.create_workspace_project(uuid,text,text,date)', 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('anon', 'public.restore_workspace_task(uuid,uuid)', 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('anon', 'public.update_workspace_task_progress(uuid,uuid,text)', 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('service_role', 'public.create_workspace_project(uuid,text,text,date)', 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('service_role', 'public.restore_workspace_task(uuid,uuid)', 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('service_role', 'public.update_workspace_task_progress(uuid,uuid,text)', 'EXECUTE'),
  'all Project/Task RPCs are authenticated-only and are not service-role endpoints'
);

-- Owner A creates the primary project; Owner B creates a project in another workspace.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000001', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT pg_catalog.set_config('test.project_a', public.create_workspace_project(pg_catalog.current_setting('test.workspace_a')::uuid, 'Project A', 'Primary project', NULL)::text, true);
RESET ROLE;

SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000004', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
SELECT pg_catalog.set_config('test.project_b', public.create_workspace_project(pg_catalog.current_setting('test.workspace_b')::uuid, 'Project B', NULL, NULL)::text, true);
RESET ROLE;

-- Owner creates a controlled task with priority and deadline; Member must not alter it.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000001', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT pg_catalog.set_config('test.task_owner', public.create_workspace_task(
  pg_catalog.current_setting('test.workspace_a')::uuid,
  pg_catalog.current_setting('test.project_a')::uuid,
  'Owner controlled task', 'Owner assigns the task and deadline', 'high',
  '42000000-0000-4000-8000-000000000001', '2027-02-01'::date
)::text, true);
RESET ROLE;

-- Owner owns Project setup. Member creates their own task and updates progress only.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000002', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SELECT throws_ok(
  pg_catalog.format('SELECT public.create_workspace_project(%L::uuid, %L, NULL, NULL)', pg_catalog.current_setting('test.workspace_a'), 'Member Project'),
  '42501', NULL,
  'Workspace Member cannot create a Project'
);
SELECT throws_ok(
  pg_catalog.format('SELECT public.update_workspace_project(%L::uuid,%L::uuid,%L,NULL,NULL,%L)', pg_catalog.current_setting('test.workspace_a'), pg_catalog.current_setting('test.project_a'), 'Member edit forbidden', 'active'),
  '42501', NULL,
  'Workspace Member cannot edit Project settings'
);
SELECT pg_catalog.set_config('test.task_a', public.create_workspace_task(
  pg_catalog.current_setting('test.workspace_a')::uuid,
  pg_catalog.current_setting('test.project_a')::uuid,
  'Task created by Member', 'Member task body', 'normal', '42000000-0000-4000-8000-000000000002', NULL
)::text, true);
SELECT throws_ok(
  pg_catalog.format('SELECT public.create_workspace_task(%L::uuid,%L::uuid,%L,NULL,%L,%L::uuid,NULL)', pg_catalog.current_setting('test.workspace_a'), pg_catalog.current_setting('test.project_a'), 'Member high priority', 'high', '42000000-0000-4000-8000-000000000002'),
  '42501', NULL,
  'Member cannot set Task priority'
);
SELECT throws_ok(
  pg_catalog.format('SELECT public.create_workspace_task(%L::uuid,%L::uuid,%L,NULL,%L,%L::uuid,%L::date)', pg_catalog.current_setting('test.workspace_a'), pg_catalog.current_setting('test.project_a'), 'Member deadline forbidden', 'normal', '42000000-0000-4000-8000-000000000002', '2027-02-02'),
  '42501', NULL,
  'Member cannot set Task deadline'
);
SELECT throws_ok(
  pg_catalog.format('SELECT public.create_workspace_task(%L::uuid,%L::uuid,%L,NULL,%L,%L::uuid,NULL)', pg_catalog.current_setting('test.workspace_a'), pg_catalog.current_setting('test.project_a'), 'Member assigns other user', 'normal', '42000000-0000-4000-8000-000000000001'),
  '42501', NULL,
  'Member cannot assign work to another user'
);
SELECT lives_ok(
  pg_catalog.format('SELECT public.update_workspace_task_progress(%L::uuid,%L::uuid,%L)',
    pg_catalog.current_setting('test.workspace_a'), pg_catalog.current_setting('test.task_a'), 'in_progress'),
  'Member can update progress on a Task assigned to themselves'
);
SELECT throws_ok(
  pg_catalog.format('SELECT public.update_workspace_task_progress(%L::uuid,%L::uuid,%L)',
    pg_catalog.current_setting('test.workspace_a'), pg_catalog.current_setting('test.task_owner'), 'done'),
  '42501', NULL,
  'Member cannot update progress on a Task assigned to the Owner'
);
SELECT throws_ok(
  pg_catalog.format('SELECT public.update_workspace_task(%L::uuid,%L::uuid,%L,NULL,%L,%L,%L::uuid,NULL)',
    pg_catalog.current_setting('test.workspace_a'), pg_catalog.current_setting('test.task_a'), 'Member cannot change task details', 'blocked', 'high', '42000000-0000-4000-8000-000000000002'),
  '42501', NULL,
  'Member cannot edit Task details or priority'
);
SELECT throws_ok(
  pg_catalog.format('SELECT public.archive_workspace_task(%L::uuid,%L::uuid)', pg_catalog.current_setting('test.workspace_a'), pg_catalog.current_setting('test.task_a')),
  '42501', NULL,
  'Member cannot archive a Task'
);
RESET ROLE;

SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000003', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
SELECT is((SELECT pg_catalog.count(*)::integer FROM public.workspace_projects WHERE workspace_id = pg_catalog.current_setting('test.workspace_a')::uuid), 1, 'Viewer can read projects in their Workspace');
SELECT is((SELECT pg_catalog.count(*)::integer FROM public.list_workspace_tasks(pg_catalog.current_setting('test.workspace_a')::uuid, pg_catalog.current_setting('test.project_a')::uuid)), 2, 'Viewer can read the Project task board');
SELECT throws_ok(
  pg_catalog.format('SELECT public.create_workspace_project(%L::uuid,%L,NULL,NULL)', pg_catalog.current_setting('test.workspace_a'), 'Viewer forbidden'),
  '42501', NULL,
  'Viewer cannot create a Project'
);
SELECT throws_ok(
  pg_catalog.format('SELECT public.create_workspace_task(%L::uuid,%L::uuid,%L,NULL,%L,NULL,NULL)', pg_catalog.current_setting('test.workspace_a'), pg_catalog.current_setting('test.project_a'), 'Viewer forbidden', 'normal'),
  '42501', NULL,
  'Viewer cannot create a Task'
);
SELECT throws_ok(
  pg_catalog.format('SELECT public.update_workspace_task(%L::uuid,%L::uuid,%L,NULL,%L,%L,NULL,NULL)', pg_catalog.current_setting('test.workspace_a'), pg_catalog.current_setting('test.task_a'), 'Viewer forbidden', 'done', 'normal'),
  '42501', NULL,
  'Viewer cannot update a Task'
);
SELECT throws_ok(
  pg_catalog.format('SELECT public.update_workspace_task_progress(%L::uuid,%L::uuid,%L)', pg_catalog.current_setting('test.workspace_a'), pg_catalog.current_setting('test.task_a'), 'done'),
  '42501', NULL,
  'Viewer cannot update Task progress'
);
RESET ROLE;

-- Assignment to a Viewer is forbidden; only Owner/Member can be assignees.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000001', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT throws_ok(
  pg_catalog.format('SELECT public.create_workspace_task(%L::uuid,%L::uuid,%L,NULL,%L,%L::uuid,NULL)', pg_catalog.current_setting('test.workspace_a'), pg_catalog.current_setting('test.project_a'), 'Invalid assignment', 'normal', '42000000-0000-4000-8000-000000000003'),
  '42501', NULL,
  'Owner cannot assign a Task to a Viewer'
);
SELECT throws_ok(
  pg_catalog.format('SELECT public.create_workspace_task(%L::uuid,%L::uuid,%L,NULL,%L,NULL,NULL)', pg_catalog.current_setting('test.workspace_a'), pg_catalog.current_setting('test.project_b'), 'Cross workspace project', 'normal'),
  '42501', NULL,
  'Workspace A cannot create a task against a Project from Workspace B'
);
SELECT throws_ok(
  pg_catalog.format('SELECT * FROM public.list_workspace_projects(%L::uuid)', pg_catalog.current_setting('test.workspace_b')),
  '42501', NULL,
  'Workspace A Owner cannot enumerate Workspace B projects'
);
RESET ROLE;

-- A Project cannot be marked complete while a visible Task is still open.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000001', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT throws_ok(
  pg_catalog.format('SELECT public.update_workspace_project(%L::uuid,%L::uuid,%L,NULL,NULL,%L)', pg_catalog.current_setting('test.workspace_a'), pg_catalog.current_setting('test.project_a'), 'Project A', 'completed'),
  '55000', NULL,
  'Project cannot complete while a Task is unfinished'
);
RESET ROLE;

-- Completion stamps completed_at and returning to an open state clears it.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000001', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT lives_ok(
  pg_catalog.format('SELECT public.update_workspace_task(%L::uuid,%L::uuid,%L,NULL,%L,%L,%L::uuid,NULL)', pg_catalog.current_setting('test.workspace_a'), pg_catalog.current_setting('test.task_a'), 'Task complete', 'done', 'high', '42000000-0000-4000-8000-000000000002'),
  'Owner can mark a Task complete'
);
RESET ROLE;
SELECT ok((SELECT completed_at IS NOT NULL FROM public.workspace_tasks WHERE id = pg_catalog.current_setting('test.task_a')::uuid), 'Completed Task receives completed_at');

SELECT lives_ok(
  pg_catalog.format('SELECT public.update_workspace_task(%L::uuid,%L::uuid,%L,NULL,%L,%L,%L::uuid,NULL)', pg_catalog.current_setting('test.workspace_a'), pg_catalog.current_setting('test.task_a'), 'Task reopened', 'in_progress', 'high', '42000000-0000-4000-8000-000000000002'),
  'Owner can move a completed Task back to an open status'
);
SELECT is((SELECT completed_at FROM public.workspace_tasks WHERE id = pg_catalog.current_setting('test.task_a')::uuid), NULL::timestamptz, 'Returning to an open status clears completed_at');
SELECT lives_ok(
  pg_catalog.format('SELECT public.update_workspace_task(%L::uuid,%L::uuid,%L,NULL,%L,%L,%L::uuid,NULL)', pg_catalog.current_setting('test.workspace_a'), pg_catalog.current_setting('test.task_a'), 'Task complete for Project', 'done', 'high', '42000000-0000-4000-8000-000000000002'),
  'Owner can complete the final open Member Task'
);
SELECT lives_ok(
  pg_catalog.format('SELECT public.update_workspace_task(%L::uuid,%L::uuid,%L,NULL,%L,%L,%L::uuid,%L::date)', pg_catalog.current_setting('test.workspace_a'), pg_catalog.current_setting('test.task_owner'), 'Owner controlled task completed', 'done', 'high', '42000000-0000-4000-8000-000000000001', '2027-02-01'),
  'Owner can complete and manage a Task assigned to themselves'
);
SELECT lives_ok(
  pg_catalog.format('SELECT public.update_workspace_project(%L::uuid,%L::uuid,%L,NULL,NULL,%L)', pg_catalog.current_setting('test.workspace_a'), pg_catalog.current_setting('test.project_a'), 'Project A', 'completed'),
  'Owner can complete a Project after all visible Tasks are done'
);
SELECT lives_ok(
  pg_catalog.format('SELECT public.update_workspace_project(%L::uuid,%L::uuid,%L,NULL,NULL,%L)', pg_catalog.current_setting('test.workspace_a'), pg_catalog.current_setting('test.project_a'), 'Project A', 'active'),
  'Owner can reopen a completed Project'
);

-- A Member cannot archive or reopen a Project. Owner archive closes task writes; Owner can reopen.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000002', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SELECT throws_ok(
  pg_catalog.format('SELECT public.update_workspace_project(%L::uuid,%L::uuid,%L,NULL,NULL,%L)', pg_catalog.current_setting('test.workspace_a'), pg_catalog.current_setting('test.project_a'), 'Member archived', 'archived'),
  '42501', NULL,
  'Member cannot archive a Project'
);
RESET ROLE;

SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000001', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT lives_ok(
  pg_catalog.format('SELECT public.update_workspace_project(%L::uuid,%L::uuid,%L,NULL,NULL,%L)', pg_catalog.current_setting('test.workspace_a'), pg_catalog.current_setting('test.project_a'), 'Project A', 'archived'),
  'Owner can archive a Project'
);
SELECT throws_ok(
  pg_catalog.format('SELECT public.update_workspace_project(%L::uuid,%L::uuid,%L,NULL,NULL,%L)', pg_catalog.current_setting('test.workspace_a'), pg_catalog.current_setting('test.project_a'), 'Project A', 'completed'),
  '55000', NULL,
  'Archived Project must be reopened before changing status'
);
SELECT throws_ok(
  pg_catalog.format('SELECT public.create_workspace_task(%L::uuid,%L::uuid,%L,NULL,%L,NULL,NULL)', pg_catalog.current_setting('test.workspace_a'), pg_catalog.current_setting('test.project_a'), 'Blocked by archived project', 'normal'),
  '55000', NULL,
  'Archived Project blocks new Tasks'
);
RESET ROLE;

-- The Project is now genuinely archived: a Member cannot reopen it.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000002', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SELECT throws_ok(
  pg_catalog.format('SELECT public.update_workspace_project(%L::uuid,%L::uuid,%L,NULL,NULL,%L)', pg_catalog.current_setting('test.workspace_a'), pg_catalog.current_setting('test.project_a'), 'Member reopen', 'active'),
  '42501', NULL,
  'Member cannot reopen an archived Project'
);
RESET ROLE;

SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000001', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT lives_ok(
  pg_catalog.format('SELECT public.update_workspace_project(%L::uuid,%L::uuid,%L,NULL,NULL,%L)', pg_catalog.current_setting('test.workspace_a'), pg_catalog.current_setting('test.project_a'), 'Project A', 'active'),
  'Owner can reopen an archived Project'
);
RESET ROLE;

-- A soft-archived Task remains stored and can be restored by an authorized writer.
-- Use an isolated Project so board-count assertions are not affected by the
-- other Tasks that were created for Owner/Member lifecycle tests above.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000001', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT pg_catalog.set_config('test.archive_project', public.create_workspace_project(
  pg_catalog.current_setting('test.workspace_a')::uuid, 'Archive lifecycle project', NULL, NULL
)::text, true);
SELECT pg_catalog.set_config('test.archive_task', public.create_workspace_task(
  pg_catalog.current_setting('test.workspace_a')::uuid,
  pg_catalog.current_setting('test.archive_project')::uuid,
  'Task for archive lifecycle', NULL, 'normal', '42000000-0000-4000-8000-000000000001', NULL
)::text, true);
SELECT lives_ok(
  pg_catalog.format('SELECT public.archive_workspace_task(%L::uuid,%L::uuid)', pg_catalog.current_setting('test.workspace_a'), pg_catalog.current_setting('test.archive_task')),
  'Owner can archive a Task without deleting it'
);
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000002', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SELECT throws_ok(
  pg_catalog.format('SELECT public.restore_workspace_task(%L::uuid,%L::uuid)', pg_catalog.current_setting('test.workspace_a'), pg_catalog.current_setting('test.archive_task')),
  '42501', NULL,
  'Member cannot restore an archived Task'
);
RESET ROLE;
SELECT is((SELECT pg_catalog.count(*)::integer FROM public.workspace_tasks WHERE id = pg_catalog.current_setting('test.archive_task')::uuid), 1, 'Archived Task remains in the database');
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000001', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT is((SELECT pg_catalog.count(*)::integer FROM public.list_workspace_tasks(pg_catalog.current_setting('test.workspace_a')::uuid, pg_catalog.current_setting('test.archive_project')::uuid)), 0, 'Archived Task is hidden from the default board');
SELECT is((SELECT pg_catalog.count(*)::integer FROM public.list_workspace_tasks(pg_catalog.current_setting('test.workspace_a')::uuid, pg_catalog.current_setting('test.archive_project')::uuid, true)), 1, 'Archived Task appears when the archive view is requested');
SELECT lives_ok(
  pg_catalog.format('SELECT public.restore_workspace_task(%L::uuid,%L::uuid)', pg_catalog.current_setting('test.workspace_a'), pg_catalog.current_setting('test.archive_task')),
  'Owner can restore an archived Task'
);
RESET ROLE;
SELECT is((SELECT archived_at FROM public.workspace_tasks WHERE id = pg_catalog.current_setting('test.archive_task')::uuid), NULL::timestamptz, 'Restored Task returns to the active board');
SELECT is((SELECT assignee_user_id FROM public.workspace_tasks WHERE id = pg_catalog.current_setting('test.archive_task')::uuid), '42000000-0000-4000-8000-000000000001'::uuid, 'Archiving a Task retains its assignment so it can be restored');

-- Changing a member to Viewer clears existing assignments; removing a member does likewise via FK.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000001', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT pg_catalog.set_config('test.task_member_downgrade', public.create_workspace_task(
  pg_catalog.current_setting('test.workspace_a')::uuid,
  pg_catalog.current_setting('test.project_a')::uuid,
  'Task before role downgrade', NULL, 'normal', '42000000-0000-4000-8000-000000000002', NULL
)::text, true);
SELECT lives_ok(
  pg_catalog.format('SELECT public.change_workspace_member_role(%L::uuid,%L::uuid,%L)', pg_catalog.current_setting('test.workspace_a'), '42000000-0000-4000-8000-000000000002', 'viewer'),
  'Owner can convert a Member to Viewer'
);
RESET ROLE;
SELECT is((SELECT assignee_user_id FROM public.workspace_tasks WHERE id = pg_catalog.current_setting('test.task_member_downgrade')::uuid), NULL::uuid, 'Converting an assignee to Viewer automatically clears assignment');

-- Removing a Member also clears Task assignment through the composite FK.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000001', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT lives_ok(
  pg_catalog.format('SELECT public.change_workspace_member_role(%L::uuid,%L::uuid,%L)', pg_catalog.current_setting('test.workspace_a'), '42000000-0000-4000-8000-000000000002', 'member'),
  'Owner can restore Member role before removal test'
);
SELECT pg_catalog.set_config('test.task_member_removed', public.create_workspace_task(
  pg_catalog.current_setting('test.workspace_a')::uuid,
  pg_catalog.current_setting('test.project_a')::uuid,
  'Task assigned before Member removal', NULL, 'normal', '42000000-0000-4000-8000-000000000002', NULL
)::text, true);
SELECT lives_ok(
  pg_catalog.format('SELECT public.remove_workspace_member(%L::uuid,%L::uuid)', pg_catalog.current_setting('test.workspace_a'), '42000000-0000-4000-8000-000000000002'),
  'Owner can remove a Member from the Workspace'
);
RESET ROLE;
SELECT is((SELECT assignee_user_id FROM public.workspace_tasks WHERE id = pg_catalog.current_setting('test.task_member_removed')::uuid), NULL::uuid, 'Removing a Member automatically clears Task assignment');

-- Workspace archive also blocks writes through the new module.
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claim.sub', '42000000-0000-4000-8000-000000000001', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"sub":"42000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT lives_ok(pg_catalog.format('SELECT public.archive_workspace(%L::uuid)', pg_catalog.current_setting('test.workspace_a')), 'Owner can archive the Workspace after tasks exist');
SELECT throws_ok(
  pg_catalog.format('SELECT public.create_workspace_project(%L::uuid,%L,NULL,NULL)', pg_catalog.current_setting('test.workspace_a'), 'Blocked project'),
  '55000', NULL,
  'Archived Workspace blocks Project creation'
);
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
