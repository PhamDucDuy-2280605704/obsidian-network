"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PROJECT_STATUSES = ["active", "completed", "archived"] as const;
const TASK_STATUSES = ["todo", "in_progress", "blocked", "done"] as const;
const TASK_PRIORITIES = ["low", "normal", "high", "urgent"] as const;

type WorkspaceContext = {
  supabase: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>;
  userId: string;
  workspaceId: string;
  projectPath: string;
  role: "owner" | "member";
};

function textField(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function optionalDate(formData: FormData, key: string): string | null | undefined {
  const value = textField(formData, key);
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value
    ? undefined
    : value;
}

function workspaceIdFromForm(formData: FormData): string {
  const value = textField(formData, "workspace_id");
  if (!UUID_PATTERN.test(value)) redirect("/workspaces?status=invalid-workspace");
  return value;
}

function idField(formData: FormData, key: string): string {
  const value = textField(formData, key);
  if (!UUID_PATTERN.test(value)) return "";
  return value;
}

async function requireWorkspaceWriter(formData: FormData): Promise<WorkspaceContext> {
  const workspaceId = workspaceIdFromForm(formData);
  const projectPath = `/workspaces/${workspaceId}/projects`;
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/login?status=setup");

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect(`/login?next=${encodeURIComponent(projectPath)}`);
  const { data: isPlatformAdmin, error: roleError } = await supabase.rpc("current_user_is_platform_admin");
  if (roleError) redirect(`${projectPath}?status=auth-unavailable`);
  if (isPlatformAdmin === true) redirect("/admin/login?status=user-portal-denied");
  if (textField(formData, "expected_user_id") !== user.id) {
    redirect(`${projectPath}?status=session-changed`);
  }

  const [{ data: membership, error: membershipError }, { data: workspace, error: workspaceError }] = await Promise.all([
    supabase.from("workspace_members").select("role").eq("workspace_id", workspaceId).eq("user_id", user.id).maybeSingle(),
    supabase.from("workspaces").select("status").eq("id", workspaceId).maybeSingle(),
  ]);

  if (membershipError || workspaceError || !membership || !workspace) {
    redirect(`${projectPath}?status=access-denied`);
  }
  if (membership.role !== "owner" && membership.role !== "member") {
    redirect(`${projectPath}?status=read-only`);
  }
  if (workspace.status !== "active") redirect(`${projectPath}?status=workspace-archived`);

  return { supabase, userId: user.id, workspaceId, projectPath, role: membership.role as "owner" | "member" };
}

async function requireWorkspaceOwner(formData: FormData): Promise<WorkspaceContext> {
  const context = await requireWorkspaceWriter(formData);
  if (context.role !== "owner") redirect(`${context.projectPath}?status=owner-only`);
  return context;
}

function refreshWorkspaceTaskPaths(workspaceId: string, projectId?: string) {
  revalidatePath(`/workspaces/${workspaceId}`);
  revalidatePath(`/workspaces/${workspaceId}/projects`);
  if (projectId) revalidatePath(`/workspaces/${workspaceId}/projects/${projectId}`);
  revalidatePath("/dashboard");
}

export async function createWorkspaceProjectAction(formData: FormData) {
  const context = await requireWorkspaceOwner(formData);
  const name = textField(formData, "name");
  const description = textField(formData, "description") || null;
  const dueDate = optionalDate(formData, "due_date");
  if (!name || Array.from(name).length > 120 || (description && Array.from(description).length > 2000) || dueDate === undefined) {
    redirect(`${context.projectPath}?status=invalid-project`);
  }

  const { data, error } = await context.supabase.rpc("create_workspace_project", {
    p_workspace_id: context.workspaceId,
    p_name: name,
    p_description: description,
    p_due_date: dueDate,
  });
  if (error || typeof data !== "string" || !UUID_PATTERN.test(data)) {
    redirect(`${context.projectPath}?status=create-project-error`);
  }

  refreshWorkspaceTaskPaths(context.workspaceId);
  redirect(`${context.projectPath}/${data}?status=project-created`);
}

export async function updateWorkspaceProjectAction(formData: FormData) {
  const context = await requireWorkspaceOwner(formData);
  const projectId = idField(formData, "project_id");
  const name = textField(formData, "name");
  const description = textField(formData, "description") || null;
  const dueDate = optionalDate(formData, "due_date");
  const status = textField(formData, "status");
  if (!projectId) redirect(`${context.projectPath}?status=invalid-project`);
  const detailPath = `${context.projectPath}/${projectId}`;
  if (!name || Array.from(name).length > 120 || (description && Array.from(description).length > 2000) || dueDate === undefined || !PROJECT_STATUSES.includes(status as typeof PROJECT_STATUSES[number])) {
    redirect(`${detailPath}?status=invalid-project`);
  }
  if (status === "archived" && formData.get("confirm_archive_project") !== "yes") {
    redirect(`${detailPath}?status=confirmation-required`);
  }

  const { error } = await context.supabase.rpc("update_workspace_project", {
    p_workspace_id: context.workspaceId,
    p_project_id: projectId,
    p_name: name,
    p_description: description,
    p_due_date: dueDate,
    p_status: status,
  });
  if (error) {
    if (error.message?.includes("Project has unfinished tasks")) redirect(`${detailPath}?status=project-open-tasks`);
    redirect(`${detailPath}?status=update-project-error`);
  }

  refreshWorkspaceTaskPaths(context.workspaceId, projectId);
  redirect(`${detailPath}?status=project-updated`);
}

export async function createWorkspaceTaskAction(formData: FormData) {
  const context = await requireWorkspaceWriter(formData);
  const projectId = idField(formData, "project_id");
  const title = textField(formData, "title");
  const description = textField(formData, "description") || null;
  const priority = textField(formData, "priority") || "normal";
  const assigneeValue = textField(formData, "assignee_user_id");
  const assigneeUserId = assigneeValue ? idField(formData, "assignee_user_id") : null;
  const dueDate = optionalDate(formData, "due_date");
  if (!projectId) redirect(`${context.projectPath}?status=invalid-project`);
  const detailPath = `${context.projectPath}/${projectId}`;
  if (!title || Array.from(title).length > 160 || (description && Array.from(description).length > 4000) || !TASK_PRIORITIES.includes(priority as typeof TASK_PRIORITIES[number]) || (assigneeValue && !assigneeUserId) || dueDate === undefined) {
    redirect(`${detailPath}?status=invalid-task`);
  }

  const { data, error } = await context.supabase.rpc("create_workspace_task", {
    p_workspace_id: context.workspaceId,
    p_project_id: projectId,
    p_title: title,
    p_description: description,
    p_priority: priority,
    p_assignee_user_id: assigneeUserId,
    p_due_date: dueDate,
  });
  if (error || typeof data !== "string" || !UUID_PATTERN.test(data)) {
    redirect(`${detailPath}?status=create-task-error`);
  }

  refreshWorkspaceTaskPaths(context.workspaceId, projectId);
  redirect(`${detailPath}?status=task-created`);
}

export async function updateWorkspaceTaskAction(formData: FormData) {
  const context = await requireWorkspaceOwner(formData);
  const projectId = idField(formData, "project_id");
  const taskId = idField(formData, "task_id");
  const title = textField(formData, "title");
  const description = textField(formData, "description") || null;
  const status = textField(formData, "status");
  const priority = textField(formData, "priority");
  const assigneeValue = textField(formData, "assignee_user_id");
  const assigneeUserId = assigneeValue ? idField(formData, "assignee_user_id") : null;
  const dueDate = optionalDate(formData, "due_date");
  if (!projectId || !taskId) redirect(`${context.projectPath}?status=invalid-task`);
  const detailPath = `${context.projectPath}/${projectId}`;
  if (!title || Array.from(title).length > 160 || (description && Array.from(description).length > 4000) || !TASK_STATUSES.includes(status as typeof TASK_STATUSES[number]) || !TASK_PRIORITIES.includes(priority as typeof TASK_PRIORITIES[number]) || (assigneeValue && !assigneeUserId) || dueDate === undefined) {
    redirect(`${detailPath}?status=invalid-task`);
  }

  const { error } = await context.supabase.rpc("update_workspace_task", {
    p_workspace_id: context.workspaceId,
    p_task_id: taskId,
    p_title: title,
    p_description: description,
    p_status: status,
    p_priority: priority,
    p_assignee_user_id: assigneeUserId,
    p_due_date: dueDate,
  });
  if (error) redirect(`${detailPath}?status=update-task-error`);

  refreshWorkspaceTaskPaths(context.workspaceId, projectId);
  redirect(`${detailPath}?status=task-updated`);
}

export async function updateWorkspaceTaskProgressAction(formData: FormData) {
  const context = await requireWorkspaceWriter(formData);
  const projectId = idField(formData, "project_id");
  const taskId = idField(formData, "task_id");
  const status = textField(formData, "status");
  if (!projectId || !taskId || !TASK_STATUSES.includes(status as typeof TASK_STATUSES[number])) {
    redirect(`${context.projectPath}?status=invalid-task`);
  }

  const detailPath = `${context.projectPath}/${projectId}`;
  const { error } = await context.supabase.rpc("update_workspace_task_progress", {
    p_workspace_id: context.workspaceId,
    p_task_id: taskId,
    p_status: status,
  });
  if (error) redirect(`${detailPath}?status=update-progress-error`);

  refreshWorkspaceTaskPaths(context.workspaceId, projectId);
  redirect(`${detailPath}?status=progress-updated`);
}

export async function archiveWorkspaceTaskAction(formData: FormData) {
  const context = await requireWorkspaceOwner(formData);
  const projectId = idField(formData, "project_id");
  const taskId = idField(formData, "task_id");
  if (!projectId || !taskId) redirect(`${context.projectPath}?status=invalid-task`);
  const detailPath = `${context.projectPath}/${projectId}`;
  if (formData.get("confirm_archive") !== "yes") redirect(`${detailPath}?status=confirmation-required`);

  const { error } = await context.supabase.rpc("archive_workspace_task", {
    p_workspace_id: context.workspaceId,
    p_task_id: taskId,
  });
  if (error) redirect(`${detailPath}?status=archive-task-error`);

  refreshWorkspaceTaskPaths(context.workspaceId, projectId);
  redirect(`${detailPath}?status=task-archived`);
}


export async function restoreWorkspaceTaskAction(formData: FormData) {
  const context = await requireWorkspaceOwner(formData);
  const projectId = idField(formData, "project_id");
  const taskId = idField(formData, "task_id");
  if (!projectId || !taskId) redirect(`${context.projectPath}?status=invalid-task`);
  const detailPath = `${context.projectPath}/${projectId}`;

  const { error } = await context.supabase.rpc("restore_workspace_task", {
    p_workspace_id: context.workspaceId,
    p_task_id: taskId,
  });
  if (error) redirect(`${detailPath}?status=restore-task-error&archived=1`);

  refreshWorkspaceTaskPaths(context.workspaceId, projectId);
  redirect(`${detailPath}?status=task-restored`);
}
