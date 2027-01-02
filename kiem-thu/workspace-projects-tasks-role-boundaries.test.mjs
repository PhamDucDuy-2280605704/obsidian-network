import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

function functionBody(sql, name) {
  const marker = `CREATE OR REPLACE FUNCTION public.${name}(`;
  const start = sql.indexOf(marker);
  assert.ok(start >= 0, `missing function ${name}`);
  const next = sql.indexOf("CREATE OR REPLACE FUNCTION", start + marker.length);
  return sql.slice(start, next < 0 ? sql.length : next);
}

test("Role-boundary migration pins safe SECURITY DEFINER functions and grants authenticated only", async () => {
  const sql = await read("supabase/migrations/20261231120000_projects_tasks_role_boundaries.sql");
  const functions = ["create_workspace_project", "update_workspace_project", "create_workspace_task", "update_workspace_task", "update_workspace_task_progress", "archive_workspace_task", "restore_workspace_task"];
  for (const name of functions) {
    const body = functionBody(sql, name);
    assert.match(body, /SECURITY DEFINER/);
    assert.match(body, /SET search_path = ''/);
    assert.match(sql, new RegExp(`REVOKE ALL ON FUNCTION public\\.${name}\\(`));
    assert.match(sql, new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${name}\\(`));
  }
  assert.match(sql, /Only Workspace Owner can create a Project/);
  assert.match(sql, /Only Workspace Owner can manage Project settings/);
  assert.match(sql, /Only Workspace Owner can edit Task details/);
  assert.match(sql, /Members can create only self-assigned standard Tasks/);
  assert.match(sql, /Members can update progress only on Tasks assigned to themselves/);
  assert.match(sql, /Only Workspace Owner can archive a Task/);
  assert.match(sql, /Only Workspace Owner can restore a Task/);
  const archiveTask = functionBody(sql, "archive_workspace_task");
  assert.doesNotMatch(archiveTask, /assignee_user_id\s*=\s*NULL/);
  assert.match(sql, /Project has unfinished tasks/);
  assert.match(sql, /Archived Project must be reopened before changing status/);
});

test("Server actions separate Owner management from Member progress updates", async () => {
  const actions = await read("src/app/actions/workspace-tasks.ts");
  assert.match(actions, /async function requireWorkspaceOwner/);
  for (const name of ["createWorkspaceProjectAction", "updateWorkspaceProjectAction", "updateWorkspaceTaskAction", "archiveWorkspaceTaskAction", "restoreWorkspaceTaskAction"]) {
    const start = actions.indexOf(`export async function ${name}`);
    assert.ok(start >= 0, `missing ${name}`);
    const next = actions.indexOf("\nexport async function ", start + 1);
    assert.match(actions.slice(start, next < 0 ? actions.length : next), /requireWorkspaceOwner\(formData\)/, `${name} must require Owner`);
  }
  assert.match(actions, /export async function updateWorkspaceTaskProgressAction/);
  assert.match(actions, /rpc\("update_workspace_task_progress"/);
});

test("Board communicates Owner, Member and Viewer rights and separates completed from archived", async () => {
  const board = await read("src/app/workspaces/[workspaceId]/projects/[projectId]/page.tsx");
  const css = await read("src/app/workspaces/[workspaceId]/projects/[projectId]/project.module.css");
  const directory = await read("src/app/workspaces/[workspaceId]/projects/page.tsx");
  const rbac = await read("docs/RBAC-MATRIX.md");
  assert.match(board, /Owner Workspace/);
  assert.match(board, /Member thực hiện/);
  assert.match(board, /Viewer theo dõi/);
  assert.match(board, /Việc của tôi/);
  assert.match(board, /updateWorkspaceTaskProgressAction/);
  assert.match(board, /Đánh dấu hoàn thành/);
  assert.match(board, /Mở lại công việc/);
  assert.match(board, /column\.id === "done"/);
  assert.match(board, /completed_at/);
  assert.match(board, /chỉ Owner được khôi phục/);
  assert.match(board, /const lifecycleTasks = showingArchived/);
  assert.match(board, /✓ Hoàn thành Project/);
  assert.match(board, /↶ Mở lại Project/);
  assert.match(css, /\.columnDone/);
  assert.match(css, /\.taskCardDone/);
  assert.match(css, /\.quickCompleteForm/);
  assert.match(css, /\.ownerTaskControls/);
  assert.match(directory, /const canManageProjects = .*role === "owner"/);
  assert.match(rbac, /Tạo Task/);
  assert.match(rbac, /Sửa tiêu đề, mô tả, người phụ trách, ưu tiên và hạn Task/);
  assert.match(rbac, /Member là người thực hiện/);
});

test("Project Archive compact UI reduces duplicate panels and preserves lifecycle actions", async () => {
  const css = await read("src/app/workspaces/[workspaceId]/projects/[projectId]/project.module.css");
  const board = await read("src/app/workspaces/[workspaceId]/projects/[projectId]/page.tsx");

  assert.match(css, /OBSIDIAN COMPACT PROJECT ARCHIVE UI v1\.0\.6/);
  assert.match(css, /\.roleGuide\s*\{[\s\S]*?display:\s*flex/);
  assert.match(css, /\.summary\s*\{\s*display:\s*none !important;/);
  assert.match(css, /\.projectSettings\s*,\s*\.createTask\s*\{/);
  assert.match(css, /\.footerNote\s*\{\s*display:\s*none;/);

  // These are presentation-only assertions: existing lifecycle actions and
  // server boundaries must remain in place after the CSS update.
  for (const marker of [
    "archiveWorkspaceTaskAction",
    "restoreWorkspaceTaskAction",
    "updateWorkspaceProjectAction",
    "project.status === \"completed\"",
    "archived_at",
  ]) assert.ok(board.includes(marker), `Project Archive behavior must remain: ${marker}`);
  for (const selector of [
    ".projectReopenButton",
    ".projectCompleteButton",
    ".completeTaskButton",
    ".reopenTaskButton",
    ".archivedLabel",
  ]) assert.ok(css.includes(selector), `Existing lifecycle styling must remain: ${selector}`);
});
