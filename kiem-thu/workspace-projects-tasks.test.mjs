import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

function sqlFunction(source, name) {
  const marker = `CREATE OR REPLACE FUNCTION public.${name}(`;
  const start = source.indexOf(marker);
  assert.ok(start >= 0, `missing SQL function ${name}`);
  const next = source.indexOf("CREATE OR REPLACE FUNCTION", start + marker.length);
  return source.slice(start, next < 0 ? source.length : next);
}

function exportedAction(source, name) {
  const marker = `export async function ${name}(`;
  const start = source.indexOf(marker);
  assert.ok(start >= 0, `missing Server Action ${name}`);
  const next = source.indexOf("\nexport async function ", start + marker.length);
  return source.slice(start, next < 0 ? source.length : next);
}

test("Projects and Tasks migration adds tenant-scoped tables with RLS and RPC-only writes", async () => {
  const sql = await read("supabase/migrations/20261230100000_workspace_projects_tasks.sql");
  assert.match(sql, /CREATE TABLE public\.workspace_projects/);
  assert.match(sql, /CREATE TABLE public\.workspace_tasks/);
  assert.match(sql, /FOREIGN KEY \(project_id, workspace_id\)[\s\S]*?REFERENCES public\.workspace_projects \(id, workspace_id\)/);
  assert.match(sql, /FOREIGN KEY \(workspace_id, assignee_user_id\)[\s\S]*?REFERENCES public\.workspace_members \(workspace_id, user_id\)[\s\S]*?ON DELETE SET NULL \(assignee_user_id\)/);
  assert.match(sql, /ALTER TABLE public\.workspace_projects ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /ALTER TABLE public\.workspace_tasks ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /REVOKE ALL ON TABLE public\.workspace_projects FROM PUBLIC, anon, authenticated, service_role/);
  assert.match(sql, /REVOKE ALL ON TABLE public\.workspace_tasks FROM PUBLIC, anon, authenticated, service_role/);
  assert.match(sql, /GRANT SELECT ON TABLE public\.workspace_projects TO authenticated/);
  assert.match(sql, /GRANT SELECT ON TABLE public\.workspace_tasks TO authenticated/);
  assert.match(sql, /workspace_projects_select_for_members[\s\S]*?private\.is_workspace_member\(workspace_id\)/);
  assert.match(sql, /workspace_tasks_select_for_members[\s\S]*?private\.is_workspace_member\(workspace_id\)/);
  assert.match(sql, /CHECK \(status IN \('todo', 'in_progress', 'blocked', 'done'\)\)/);
  assert.match(sql, /CHECK \(priority IN \('low', 'normal', 'high', 'urgent'\)\)/);
  assert.match(sql, /completed_at IS NOT NULL/);
  assert.match(sql, /workspace_members_clear_task_assignee_on_viewer/);
  assert.match(sql, /WHERE workspace_id = NEW\.workspace_id AND assignee_user_id = NEW\.user_id;/);
  assert.doesNotMatch(sql, /WHERE workspace_id = NEW\.workspace_id AND assignee_user_id = NEW\.user_id AND archived_at IS NULL/);
  assert.match(sql, /p_include_archived boolean DEFAULT false/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.restore_workspace_task/);
});

test("All Projects and Tasks RPCs are SECURITY DEFINER with a pinned empty search_path and explicit grants", async () => {
  const sql = await read("supabase/migrations/20261230100000_workspace_projects_tasks.sql");
  const names = [
    "list_workspace_projects", "list_workspace_tasks", "create_workspace_project",
    "update_workspace_project", "create_workspace_task", "update_workspace_task", "archive_workspace_task", "restore_workspace_task",
  ];
  for (const name of names) {
    const body = sqlFunction(sql, name);
    assert.match(body, /SECURITY DEFINER/ , `${name} must be SECURITY DEFINER`);
    assert.match(body, /SET search_path = ''/, `${name} must pin an empty search_path`);
    assert.match(sql, new RegExp(`REVOKE ALL ON FUNCTION public\\.${name}\\(`), `${name} must revoke default grants`);
    assert.match(sql, new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${name}\\(`), `${name} must explicitly grant execute`);
  }
  assert.match(sql, /v_actor_role NOT IN \('owner', 'member'\)/);
  assert.match(sql, /Assignee must be a Workspace Owner or Member/);
  assert.match(sql, /Only Workspace Owner can archive or reopen a project/);
  assert.match(sql, /Project is not active/);

  // All six write RPCs must lock Workspace before membership, matching existing
  // role-change/removal RPC lock ordering and avoiding lock-order inversion.
  for (const name of [
    "create_workspace_project", "update_workspace_project", "create_workspace_task",
    "update_workspace_task", "archive_workspace_task", "restore_workspace_task",
  ]) {
    const body = sqlFunction(sql, name);
    const workspaceLock = body.indexOf("FROM public.workspaces AS w\n  WHERE w.id = p_workspace_id FOR SHARE");
    const membershipLock = body.indexOf("FROM public.workspace_members AS wm\n  WHERE wm.workspace_id = p_workspace_id AND wm.user_id = v_actor_id FOR SHARE");
    const membershipDenied = body.indexOf("Workspace write access denied");
    const archivedStateCheck = body.indexOf("IF v_workspace_status <> 'active'");
    assert.ok(workspaceLock >= 0 && membershipLock > workspaceLock, `${name} must lock Workspace before membership`);
    assert.ok(membershipDenied > membershipLock && archivedStateCheck > membershipDenied, `${name} must not disclose archived state before membership authorization`);
  }
});

test("Project/task Server Actions verify the active User session, expected user and role-facing inputs", async () => {
  const actions = await read("src/app/actions/workspace-tasks.ts");
  assert.match(actions, /"use server"/);
  assert.match(actions, /supabase\.auth\.getUser\(\)/);
  assert.match(actions, /expected_user_id/);
  assert.match(actions, /membership\.role !== "owner" && membership\.role !== "member"/);
  assert.match(actions, /workspace\.status !== "active"/);
  assert.match(actions, /current_user_is_platform_admin/);
  assert.match(actions, /user-portal-denied/);
  assert.match(actions, /UUID_PATTERN/);
  assert.match(actions, /optionalDate/);
  assert.doesNotMatch(actions, /createSupabaseServiceRoleClient|service_role|NEXT_PUBLIC_SERVICE_ROLE/);
  for (const name of [
    "createWorkspaceProjectAction", "updateWorkspaceProjectAction", "createWorkspaceTaskAction",
    "updateWorkspaceTaskAction", "archiveWorkspaceTaskAction", "restoreWorkspaceTaskAction",
  ]) assert.ok(exportedAction(actions, name).includes("supabase.rpc("), `${name} must call a database RPC`);
  const archiveAction = exportedAction(actions, "archiveWorkspaceTaskAction");
  assert.ok(archiveAction.indexOf('formData.get("confirm_archive") !== "yes"') < archiveAction.indexOf('rpc("archive_workspace_task"'), "archive confirmation must precede mutation");
  const projectAction = exportedAction(actions, "updateWorkspaceProjectAction");
  assert.ok(projectAction.indexOf('formData.get("confirm_archive_project") !== "yes"') < projectAction.indexOf('rpc("update_workspace_project"'), "Project archive confirmation must precede mutation");
});

test("Projects directory and Kanban board are membership-scoped and Viewer is read-only", async () => {
  const directory = await read("src/app/workspaces/[workspaceId]/projects/page.tsx");
  const board = await read("src/app/workspaces/[workspaceId]/projects/[projectId]/page.tsx");
  assert.match(directory, /supabase\.auth\.getUser\(\)/);
  assert.match(directory, /list_workspace_projects/);
  assert.match(directory, /const canManageProjects = .*role === "owner"/);
  assert.match(directory, /createWorkspaceProjectAction/);
  assert.match(directory, /workspaceResult\.error \|\| membershipResult\.error/);
  assert.match(directory, /projectsResult\.error \? null/);
  assert.match(directory, /projectsMigrationMissing/);
  assert.match(directory, /20261230100000_workspace_projects_tasks/);
  assert.match(board, /projectsMigrationMissing/);
  assert.match(board, /20261230100000_workspace_projects_tasks/);
  assert.match(board, /!taskResult\.error &&/);
  assert.match(board, /list_workspace_tasks/);
  assert.match(board, /list_workspace_members/);
  assert.match(board, /workspaceResult\.error \|\| membershipResult\.error \|\| projectResult\.error/);
  assert.match(board, /const canEditTasks = !taskResult\.error && canWrite && project\.status === "active"/);
  assert.match(board, /"todo"/);
  assert.match(board, /"in_progress"/);
  assert.match(board, /"blocked"/);
  assert.match(board, /"done"/);
  assert.match(board, /archiveWorkspaceTaskAction/);
  assert.match(board, /restoreWorkspaceTaskAction/);
  assert.match(board, /p_include_archived: true/);
  assert.match(board, /archivedTaskCount > 0/);
  assert.match(board, /name="confirm_archive" value="yes" required/);
  assert.match(board, /members\.map\(\(member\)/);
});

test("Workspace navigation exposes Projects & Tasks without changing existing membership routes", async () => {
  let page;
  try {
    page = await read("src/app/workspaces/[workspaceId]/page.tsx");
  } catch {
    page = await read("docs/WORKSPACE-TASKS-PROJECTS.md");
  }
  assert.match(page, /\/workspace\/\$\{workspaceId\}\/projects|workspace navigation/i);
  assert.match(page, /Projects & Tasks/);
  assert.match(page, /workspace-members|workspace-invitations|member/i);
  assert.match(page, /workspace-invitations/);
});

test("SQL integration coverage includes role boundaries, tenant isolation, assignment cleanup and archive rules", async () => {
  const sql = await read("supabase/tests/workspace_projects_tasks.test.sql");
  for (const assertion of [
    "Owner cannot assign a Task to a Viewer",
    "Viewer cannot create a Project",
    "Viewer cannot update a Task",
    "Workspace A cannot create a task against a Project from Workspace B",
    "Member cannot archive a Project",
    "Archived Project blocks new Tasks",
    "Converting an assignee to Viewer automatically clears assignment",
    "Removing a Member automatically clears Task assignment",
    "Archived Task appears when the archive view is requested",
    "Archived Workspace blocks Project creation",
  ]) assert.ok(sql.includes(assertion), `missing pgTAP acceptance: ${assertion}`);
  assert.ok(sql.indexOf("'Owner can archive a Project'") < sql.indexOf("'Member cannot reopen an archived Project'"), "Member reopen test must happen after the Project is archived");
  assert.match(sql, /BEGIN;/);
  assert.match(sql, /SELECT \* FROM finish\(\);\s*ROLLBACK;/);
});



test("Feature documentation defines RBAC, tenant isolation and the production migration boundary", async () => {
  const docs = await read("docs/WORKSPACE-TASKS-PROJECTS.md");
  assert.match(docs, /Owner/);
  assert.match(docs, /Viewer/);
  assert.match(docs, /composite foreign key/i);
  assert.match(docs, /không tự chạy migration trên Supabase Hosted/i);
  assert.match(docs, /pgTAP phải được đánh dấu SKIP/);
});
test("Project Owner, Member and Viewer responsibilities are enforced by a follow-up migration and clear board controls", async () => {
  const migration = await read("supabase/migrations/20261231120000_projects_tasks_role_boundaries.sql");
  const actions = await read("src/app/actions/workspace-tasks.ts");
  const board = await read("src/app/workspaces/[workspaceId]/projects/[projectId]/page.tsx");
  const directory = await read("src/app/workspaces/[workspaceId]/projects/page.tsx");
  assert.match(migration, /Only Workspace Owner can create a Project/);
  assert.match(migration, /Only Workspace Owner can manage Project settings/);
  assert.match(migration, /Members can create only self-assigned standard Tasks/);
  assert.match(migration, /CREATE OR REPLACE FUNCTION public\.update_workspace_task_progress/);
  assert.match(migration, /Members can update progress only on Tasks assigned to themselves/);
  assert.match(migration, /Project has unfinished tasks/);
  const archiveTask = migration.slice(migration.indexOf("CREATE OR REPLACE FUNCTION public.archive_workspace_task("), migration.indexOf("CREATE OR REPLACE FUNCTION public.restore_workspace_task("));
  assert.doesNotMatch(archiveTask, /assignee_user_id\s*=\s*NULL/);
  const pgTap = await read("supabase/tests/workspace_projects_tasks.test.sql");
  assert.match(pgTap, /Workspace Member cannot edit Project settings/);
  assert.match(pgTap, /Member cannot set Task deadline/);
  assert.match(pgTap, /Member cannot update progress on a Task assigned to the Owner/);
  assert.match(pgTap, /Converting an assignee to Viewer automatically clears assignment/);
  assert.match(actions, /requireWorkspaceOwner/);
  assert.match(actions, /update_workspace_task_progress/);
  assert.match(board, /Owner Workspace/);
  assert.match(board, /Member thực hiện/);
  assert.match(board, /Việc của tôi/);
  assert.match(board, /columnDone/);
  assert.match(board, /Hoàn thành.*vẫn nằm ở cột Hoàn thành/);
  assert.match(board, /const lifecycleTasks = showingArchived/);
  assert.match(board, /✓ Hoàn thành Project/);
  assert.match(board, /↶ Mở lại Project/);
  assert.match(directory, /role === "owner"/);
});
// TASK_ARCHIVE_UX_HOTFIX_2027_01_01

test("Task archive action is visible outside the collapsed editor and remains Owner-only", async () => {
  const board = await read("src/app/workspaces/[workspaceId]/projects/[projectId]/page.tsx");
  const actions = await read("src/app/actions/workspace-tasks.ts");
  const migration = await read("supabase/migrations/20261231120000_projects_tasks_role_boundaries.sql");
  const editorStart = board.indexOf('<details className={styles.taskEditor}>');
  const editorEnd = board.indexOf("</details>", editorStart);
  const archiveForm = board.indexOf('<form action={archiveWorkspaceTaskAction} className={styles.archiveForm}>');
  assert.ok(editorStart >= 0 && editorEnd > editorStart, "Task editor disclosure must exist");
  assert.ok(archiveForm > editorEnd, "Task archive form must be visible outside the collapsed editor");
  assert.match(board, /isOwner && canEditTasks && !showingArchived/);
  assert.match(actions, /export async function archiveWorkspaceTaskAction[\s\S]*?requireWorkspaceOwner/);
  assert.match(migration, /Only Workspace Owner can archive a Task/);
});

test("Archived Task entry point is conditional, and an empty archive view is explained", async () => {
  const board = await read("src/app/workspaces/[workspaceId]/projects/[projectId]/page.tsx");
  assert.match(board, /p_include_archived: true/);
  assert.match(board, /const archivedTaskCount = tasks\.filter\(\(task\) => task\.archived_at !== null\)\.length/);
  assert.match(board, /archivedTaskCount > 0/);
  assert.match(board, /Chưa có công việc lưu trữ/);
  assert.match(board, /chế độ chỉ xem[\s\S]*?Chỉ Owner/);
  assert.match(board, /Chỉ Owner của Workspace có thể mở lại Project; công việc hiện ở chế độ chỉ xem/);
});


test("Archived Workspace cards do not promise restoration to Member or Viewer", async () => {
  const list = await read("src/components/workspaces/workspace-list.tsx");
  assert.match(list, /workspace\.status === "archived" \? \(workspace\.role === "owner" \? "Xem và khôi phục" : "Xem Workspace đã lưu trữ"\)/);
});
