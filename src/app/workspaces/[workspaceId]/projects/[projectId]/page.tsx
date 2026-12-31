import { PendingMark } from "@/components/ui/pending-mark";
import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { Suspense } from "react";
import {
  archiveWorkspaceTaskAction,
  createWorkspaceTaskAction,
  restoreWorkspaceTaskAction,
  updateWorkspaceProjectAction,
  updateWorkspaceTaskAction,
  updateWorkspaceTaskProgressAction,
} from "@/app/actions/workspace-tasks";
import { PrivateTopbar } from "@/components/private/private-topbar";
import { PrivateLoading } from "@/components/private/private-loading";
import { SupabaseSetupNotice } from "@/components/auth/supabase-setup-notice";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import styles from "./project.module.css";

export const metadata: Metadata = {
  title: "Project Board",
  robots: { index: false, follow: false },
};

type PageProps = {
  params: Promise<{ workspaceId: string; projectId: string }>;
  searchParams: Promise<{ status?: string; archived?: string; view?: string }>;
};

type TaskRow = {
  task_id: string;
  title: string;
  description: string | null;
  status: "todo" | "in_progress" | "blocked" | "done";
  priority: "low" | "normal" | "high" | "urgent";
  assignee_user_id: string | null;
  assignee_display_name: string | null;
  due_date: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  archived_at: string | null;
};

type MemberRow = { user_id: string; display_name: string | null; role: "owner" | "member" | "viewer" };
type ProjectRow = { id: string; workspace_id: string; name: string; description: string | null; status: "active" | "completed" | "archived"; due_date: string | null; created_at: string; updated_at: string };

const columns: Array<{ id: TaskRow["status"]; title: string; hint: string }> = [
  { id: "todo", title: "Cần làm", hint: "Việc chưa bắt đầu" },
  { id: "in_progress", title: "Đang thực hiện", hint: "Đang được xử lý" },
  { id: "blocked", title: "Bị chặn", hint: "Cần tháo gỡ" },
  { id: "done", title: "Hoàn thành", hint: "Đã hoàn tất" },
];

const notices: Record<string, { text: string; kind: "success" | "error" | "info" }> = {
  "project-created": { text: "Project đã được tạo.", kind: "success" },
  "project-updated": { text: "Project đã được cập nhật.", kind: "success" },
  "task-created": { text: "Công việc đã được tạo.", kind: "success" },
  "task-updated": { text: "Công việc đã được cập nhật.", kind: "success" },
  "task-archived": { text: "Công việc đã được lưu trữ. Dữ liệu vẫn được giữ lại.", kind: "success" },
  "task-restored": { text: "Công việc đã được khôi phục.", kind: "success" },
  "restore-task-error": { text: "Không thể khôi phục công việc. Hãy kiểm tra Project đang hoạt động.", kind: "error" },
  "invalid-task": { text: "Thông tin công việc chưa hợp lệ. Kiểm tra tiêu đề, hạn và người phụ trách.", kind: "error" },
  "invalid-project": { text: "Thông tin Project chưa hợp lệ.", kind: "error" },
  "create-task-error": { text: "Không thể tạo công việc. Kiểm tra Project đang hoạt động và quyền Member/Owner.", kind: "error" },
  "update-task-error": { text: "Không thể cập nhật công việc. Project có thể đã lưu trữ hoặc quyền của bạn đã thay đổi.", kind: "error" },
  "archive-task-error": { text: "Không thể lưu trữ công việc.", kind: "error" },
  "update-project-error": { text: "Không thể cập nhật Project. Chỉ Owner được lưu trữ hoặc mở lại Project đã lưu trữ.", kind: "error" },
  "confirmation-required": { text: "Hãy xác nhận trước khi lưu trữ Project hoặc Task.", kind: "error" },
  "owner-only": { text: "Thao tác này chỉ dành cho Owner của Workspace.", kind: "info" },
  "project-open-tasks": { text: "Chưa thể hoàn thành Project: vẫn còn công việc chưa hoàn tất. Hãy hoàn tất hoặc lưu trữ các công việc còn mở trước.", kind: "error" },
  "progress-updated": { text: "Tiến độ công việc đã được cập nhật.", kind: "success" },
  "update-progress-error": { text: "Không thể cập nhật tiến độ. Có thể công việc chưa được giao cho bạn hoặc Project đã đóng.", kind: "error" },
  "read-only": { text: "Vai trò Viewer chỉ có quyền xem.", kind: "info" },
  "workspace-archived": { text: "Workspace đang lưu trữ; mọi thao tác ghi đã bị khóa.", kind: "info" },
  "session-changed": { text: "Phiên đăng nhập đã thay đổi. Hãy tải lại trang.", kind: "error" },
};

function dateLabel(value: string | null) {
  if (!value) return "Chưa đặt hạn";
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return "Ngày không hợp lệ";
  return new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeZone: "UTC" }).format(parsed);
}

function priorityLabel(priority: TaskRow["priority"]) {
  switch (priority) {
    case "low": return "Thấp";
    case "normal": return "Bình thường";
    case "high": return "Cao";
    case "urgent": return "Khẩn cấp";
  }
}

function completedAtLabel(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Đã hoàn thành";
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(parsed);
}


async function ProjectDetailContent({ params, searchParams }: PageProps) {
  await connection();
  const { workspaceId, projectId } = await params;
  const query = await searchParams;
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidPattern.test(workspaceId) || !uuidPattern.test(projectId)) notFound();

  if (!isSupabaseConfigured()) {
    return <main id="main-content" tabIndex={-1} className="account-page"><div className="container account-card"><SupabaseSetupNotice /></div></main>;
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return <main id="main-content" tabIndex={-1} className="account-page"><div className="container account-card"><SupabaseSetupNotice /></div></main>;
  }

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect(`/login?next=${encodeURIComponent(`/workspaces/${workspaceId}/projects/${projectId}`)}`);

  const [workspaceResult, membershipResult, projectResult, taskResult, memberResult] = await Promise.all([
    supabase.from("workspaces").select("id,name,status").eq("id", workspaceId).maybeSingle(),
    supabase.from("workspace_members").select("role").eq("workspace_id", workspaceId).eq("user_id", user.id).maybeSingle(),
    supabase.from("workspace_projects").select("id,workspace_id,name,description,status,due_date,created_at,updated_at").eq("id", projectId).eq("workspace_id", workspaceId).maybeSingle(),
    supabase.rpc("list_workspace_tasks", { p_workspace_id: workspaceId, p_project_id: projectId, p_include_archived: query.archived === "1" }),
    supabase.rpc("list_workspace_members", { p_workspace_id: workspaceId }),
  ]);

  const projectsMigrationMissing = Boolean(
    projectResult.error && ["PGRST205", "42P01"].includes(projectResult.error.code ?? "") ||
    taskResult.error && ["PGRST202", "42883"].includes(taskResult.error.code ?? "") ||
    /workspace_projects|workspace_tasks|list_workspace_tasks|schema cache/i.test(
      [projectResult.error?.message, taskResult.error?.message].filter(Boolean).join(" "),
    )
  );
  if (projectsMigrationMissing) {
    return (
      <>
        <PrivateTopbar current="workspaces" userId={user.id} email={user.email ?? null} />
        <main id="main-content" tabIndex={-1} className="account-page">
          <div className="container account-card">
            <div className="auth-notice" role="status">
              <strong>Projects & Tasks chưa được bật trên Supabase Hosted.</strong>
              <span>
                Database hiện tại chưa có migration <code>20261230100000_workspace_projects_tasks</code>.
                Chưa thể mở Kanban. Cần review và áp dụng migration riêng trước khi sử dụng.
              </span>
            </div>
            <p><Link href={`/workspaces/${workspaceId}/projects`}>Quay lại danh sách Project</Link></p>
          </div>
        </main>
      </>
    );
  }

  if (workspaceResult.error || membershipResult.error || projectResult.error) {
    return <main id="main-content" tabIndex={-1} className="account-page"><div className="container account-card" role="alert">Không thể xác minh quyền hoặc tải Project lúc này. Hãy tải lại trang sau ít phút.</div></main>;
  }
  if (!workspaceResult.data || !membershipResult.data || !["owner", "member", "viewer"].includes(membershipResult.data.role) || !projectResult.data) notFound();

  const workspace = workspaceResult.data;
  const project = projectResult.data as ProjectRow;
  const role = membershipResult.data.role as "owner" | "member" | "viewer";
  const isOwner = role === "owner";
  const canWrite = workspace.status === "active" && (role === "owner" || role === "member");
  const canEditProject = isOwner && canWrite && project.status !== "archived";
  const canRestoreProject = isOwner && canWrite && project.status === "archived";
  const canEditTasks = !taskResult.error && canWrite && project.status === "active";
  const tasks = (taskResult.data ?? []) as TaskRow[];
  const showingArchived = query.archived === "1";
  const currentView = !showingArchived && role !== "viewer" && query.view === "mine"
    ? "mine"
    : !showingArchived && isOwner && query.view === "unassigned"
      ? "unassigned"
      : "all";
  // The archived RPC returns both active and archived rows. Filter first so
  // counts and cards describe exactly the tasks that the selected board shows.
  const lifecycleTasks = showingArchived
    ? tasks.filter((task) => task.archived_at !== null)
    : tasks.filter((task) => task.archived_at === null);
  const openTaskCount = tasks.filter((task) => task.archived_at === null && task.status !== "done").length;
  const visibleTasks = lifecycleTasks.filter((task) => {
    if (currentView === "mine") return task.assignee_user_id === user.id;
    if (currentView === "unassigned") return task.assignee_user_id === null;
    return true;
  });
  const boardPath = `/workspaces/${workspaceId}/projects/${projectId}`;
  const members = ((memberResult.data ?? []) as MemberRow[]).filter((member) => member.role === "owner" || member.role === "member");
  const notice = query.status ? notices[query.status] : undefined;

  return (
    <>
      <PrivateTopbar current="workspaces" userId={user.id} email={user.email ?? null} />
      <main id="main-content" tabIndex={-1} className={`account-page ${styles.page}`}>
        <div className={styles.container}>
          <nav className={styles.breadcrumb} aria-label="Breadcrumb">
            <Link href="/workspaces">Workspaces</Link><span aria-hidden="true">/</span>
            <Link href={`/workspaces/${workspaceId}`}>{workspace.name}</Link><span aria-hidden="true">/</span>
            <Link href={`/workspaces/${workspaceId}/projects`}>Projects & Tasks</Link><span aria-hidden="true">/</span>
            <span aria-current="page">{project.name}</span>
          </nav>

          <header className={styles.header}>
            <div>
              <span className={styles.eyebrow}>PROJECT BOARD / {workspace.name}</span>
              <h1>{project.name}</h1>
              <p>{project.description || "Theo dõi các công việc và tiến độ của Project."}</p>
            </div>
            <div className={styles.headerActions}>
              <span className={project.status === "active" ? styles.activeBadge : project.status === "completed" ? styles.completedBadge : styles.archivedBadge}>
                {project.status === "active" ? "ĐANG THỰC HIỆN" : project.status === "completed" ? "HOÀN THÀNH" : "ĐÃ LƯU TRỮ"}
              </span>
              <Link className={styles.secondaryButton} href={`/workspaces/${workspaceId}/projects`}>Tất cả Project</Link>
            </div>
          </header>

          {notice && <p className={`auth-feedback auth-feedback--${notice.kind}`} role={notice.kind === "error" ? "alert" : "status"}>{notice.text}</p>}
          {taskResult.error && <p className="auth-feedback auth-feedback--error" role="alert">Không thể tải Tasks. Kiểm tra migration và quyền list_workspace_tasks.</p>}
          {memberResult.error && <p className="auth-feedback auth-feedback--error" role="alert">Không thể tải danh sách thành viên để chọn người phụ trách.</p>}
          <section className={styles.roleGuide} aria-label="Quyền và trách nhiệm trong Project">
            <div>
              <span className={styles.eyebrow}>VAI TRÒ CỦA BẠN</span>
              <h2>{isOwner ? "Owner Workspace · quản lý Project" : role === "member" ? "Member thực hiện" : "Viewer theo dõi"}</h2>
              <p>{isOwner
                ? "Bạn quản lý mục tiêu Project, chia việc cho nhóm và xác nhận khi toàn bộ công việc đã hoàn tất."
                : role === "member"
                  ? "Bạn tập trung vào công việc của mình: tạo việc cần làm và cập nhật tiến độ những việc được giao."
                  : "Bạn có thể theo dõi Project và tiến độ của nhóm nhưng không thay đổi dữ liệu."}</p>
            </div>
            <ul>
              {isOwner ? <>
                <li>Tạo Project, sửa thông tin, hạn và trạng thái.</li>
                <li>Tạo việc, giao người phụ trách, đặt ưu tiên và hạn.</li>
                <li>Sửa chi tiết, lưu trữ hoặc khôi phục công việc.</li>
              </> : role === "member" ? <>
                <li>Tạo công việc của mình; Owner sẽ quản lý ưu tiên và hạn.</li>
                <li>Cập nhật trạng thái công việc được giao cho bạn.</li>
                <li>Xem toàn bộ bảng; không sửa Project hoặc phân công người khác.</li>
              </> : <>
                <li>Xem mục tiêu, bảng công việc và tiến độ.</li>
                <li>Không tạo, sửa, phân công hoặc lưu trữ dữ liệu.</li>
              </>}
            </ul>
          </section>
          {workspace.status === "archived" && <p className={styles.lockNotice}>Workspace đã lưu trữ. Bảng công việc đang ở chế độ chỉ xem.</p>}
          {project.status === "archived" && <p className={styles.lockNotice}>Project đã lưu trữ. Owner có thể mở lại Project trong phần thiết lập.</p>}
          {project.status === "completed" && <p className={styles.lockNotice}>Project đã hoàn thành. Đổi trạng thái Project về “Đang thực hiện” để tiếp tục cập nhật Tasks.</p>}

          {!taskResult.error && (
            <section className={styles.summary} aria-label="Tổng quan công việc">
              <article><span>TỔNG TASK</span><strong>{visibleTasks.length}</strong></article>
              <article><span>ĐANG THỰC HIỆN</span><strong>{visibleTasks.filter((task) => task.status === "in_progress").length}</strong></article>
              <article><span>BỊ CHẶN</span><strong>{visibleTasks.filter((task) => task.status === "blocked").length}</strong></article>
              <article><span>HOÀN THÀNH</span><strong>{visibleTasks.filter((task) => task.status === "done").length}</strong></article>
            </section>
          )}

          {canEditProject && (
            <details className={styles.projectSettings}>
              <summary>Thiết lập Project <span aria-hidden="true">⌄</span></summary>
              <form action={updateWorkspaceProjectAction} className={styles.settingsForm}>
                <input type="hidden" name="expected_user_id" value={user.id} />
                <input type="hidden" name="workspace_id" value={workspaceId} />
                <input type="hidden" name="project_id" value={projectId} />
                <label>Tên Project<input name="name" required maxLength={120} defaultValue={project.name} /></label>
                <label>Hạn dự kiến<input name="due_date" type="date" defaultValue={project.due_date ?? ""} /></label>
                <label className={styles.fullWidth}>Mô tả<textarea name="description" rows={2} maxLength={2000} defaultValue={project.description ?? ""} /></label>
                <label>Trạng thái<select name="status" defaultValue={project.status}>
                  <option value="active">{project.status !== "active" ? "Mở lại Project" : "Đang thực hiện"}</option>
                  {project.status !== "archived" && <option value="completed">Hoàn thành</option>}
                  {isOwner && <option value="archived">Lưu trữ</option>}
                </select></label>
                {isOwner && project.status !== "archived" && <label className={styles.confirmLabel}><input type="checkbox" name="confirm_archive_project" value="yes" /> Xác nhận lưu trữ nếu chọn trạng thái “Lưu trữ”.</label>}
                <div className={styles.formActions}><button className={styles.primaryButton} type="submit">Lưu thiết lập<PendingMark /></button></div>
              </form>
            </details>
          )}

          {canRestoreProject && (
            <details className={styles.projectSettings}>
              <summary>Thiết lập Project <span aria-hidden="true">⌄</span></summary>
              <form action={updateWorkspaceProjectAction} className={styles.settingsForm}>
                <input type="hidden" name="expected_user_id" value={user.id} />
                <input type="hidden" name="workspace_id" value={workspaceId} />
                <input type="hidden" name="project_id" value={projectId} />
                <input type="hidden" name="name" value={project.name} />
                <input type="hidden" name="description" value={project.description ?? ""} />
                <input type="hidden" name="due_date" value={project.due_date ?? ""} />
                <p className={styles.lockNotice}>Project đang lưu trữ. Chỉ Owner có thể mở lại để tiếp tục quản lý công việc.</p>
                <label>Trạng thái<select name="status" defaultValue="active"><option value="active">Mở lại Project</option></select></label>
                <div className={styles.formActions}><button className={styles.primaryButton} type="submit">Lưu thiết lập<PendingMark /></button></div>
              </form>
            </details>
          )}
          {canEditTasks && (
            <details className={styles.createTask}>
              <summary><span>Thêm công việc</span><span aria-hidden="true">＋</span></summary>
              <form action={createWorkspaceTaskAction} className={styles.taskForm}>
                <input type="hidden" name="expected_user_id" value={user.id} />
                <input type="hidden" name="workspace_id" value={workspaceId} />
                <input type="hidden" name="project_id" value={projectId} />
                <label className={styles.fullWidth}>Tên công việc<input name="title" required maxLength={160} placeholder="Ví dụ: Hoàn thiện trang đăng ký" /></label>
                {isOwner ? <>
                  <label>Ưu tiên<select name="priority" defaultValue="normal"><option value="low">Thấp</option><option value="normal">Bình thường</option><option value="high">Cao</option><option value="urgent">Khẩn cấp</option></select></label>
                  <label>Người phụ trách<select name="assignee_user_id" defaultValue=""><option value="">Chưa phân công</option>{members.map((member) => <option key={member.user_id} value={member.user_id}>{member.display_name || member.user_id.slice(0, 8)} · {member.role === "owner" ? "Owner" : "Member"}</option>)}</select></label>
                  <label>Hạn hoàn thành<input name="due_date" type="date" /></label>
                </> : <>
                  <input type="hidden" name="assignee_user_id" value={user.id} />
                  <p className={`${styles.fullWidth} ${styles.memberCreateHint}`}>Công việc mới sẽ được gán cho bạn với mức ưu tiên Bình thường. Owner sẽ điều phối người phụ trách, ưu tiên và hạn hoàn thành.</p>
                </>}
                <label className={styles.fullWidth}>Mô tả<textarea name="description" rows={2} maxLength={4000} placeholder="Thông tin cần thiết để hoàn thành công việc..." /></label>
                <div className={styles.formActions}><button className={styles.primaryButton} type="submit">Tạo Task <span aria-hidden="true">↗</span><PendingMark /></button></div>
              </form>
            </details>
          )}

          {!taskResult.error && (
            <>
          <div className={styles.boardHeading}>
            <div><span className={styles.eyebrow}>BẢNG CÔNG VIỆC</span><h2>{showingArchived ? "Công việc lưu trữ" : "Tiến độ Project"}</h2></div>
            <div className={styles.boardTools}>
              <span>{visibleTasks.length} công việc đang hiển thị</span>
              {isOwner && project.status === "active" && openTaskCount === 0 && !showingArchived && (
                <form action={updateWorkspaceProjectAction}>
                  <input type="hidden" name="expected_user_id" value={user.id} />
                  <input type="hidden" name="workspace_id" value={workspaceId} />
                  <input type="hidden" name="project_id" value={projectId} />
                  <input type="hidden" name="name" value={project.name} />
                  <input type="hidden" name="description" value={project.description ?? ""} />
                  <input type="hidden" name="due_date" value={project.due_date ?? ""} />
                  <input type="hidden" name="status" value="completed" />
                  <button className={styles.projectCompleteButton} type="submit">✓ Hoàn thành Project<PendingMark /></button>
                </form>
              )}
              {isOwner && project.status === "active" && openTaskCount > 0 && !showingArchived && (
                <small className={styles.projectLifecycleHint}>Còn {openTaskCount} công việc chưa hoàn thành</small>
              )}
              {isOwner && project.status !== "active" && !showingArchived && (
                <form action={updateWorkspaceProjectAction}>
                  <input type="hidden" name="expected_user_id" value={user.id} />
                  <input type="hidden" name="workspace_id" value={workspaceId} />
                  <input type="hidden" name="project_id" value={projectId} />
                  <input type="hidden" name="name" value={project.name} />
                  <input type="hidden" name="description" value={project.description ?? ""} />
                  <input type="hidden" name="due_date" value={project.due_date ?? ""} />
                  <input type="hidden" name="status" value="active" />
                  <button className={styles.projectReopenButton} type="submit">↶ Mở lại Project<PendingMark /></button>
                </form>
              )}
              <Link className={styles.secondaryButton} href={showingArchived ? `/workspaces/${workspaceId}/projects/${projectId}` : `?archived=1`}>
                {showingArchived ? "Quay lại bảng chính" : "Xem công việc lưu trữ"}
              </Link>
            </div>
          </div>
          {!showingArchived && <nav className={styles.viewFilters} aria-label="Lọc công việc">
            <Link className={currentView === "all" ? styles.filterActive : styles.filterButton} href={boardPath}>Tất cả</Link>
            {role !== "viewer" && <Link className={currentView === "mine" ? styles.filterActive : styles.filterButton} href={`${boardPath}?view=mine`}>Việc của tôi</Link>}
            {isOwner && <Link className={currentView === "unassigned" ? styles.filterActive : styles.filterButton} href={`${boardPath}?view=unassigned`}>Chưa phân công</Link>}
          </nav>}
          <section className={styles.board} aria-label="Bảng Kanban công việc">
            {columns.map((column) => {
              const columnTasks = visibleTasks.filter((task) => task.status === column.id && (showingArchived ? task.archived_at !== null : task.archived_at === null));
              return (
                <section className={`${styles.column} ${column.id === "done" && !showingArchived ? styles.columnDone : ""}`} key={column.id} aria-labelledby={`column-${column.id}`}>
                  <header className={styles.columnHeader}>
                    <div><h3 id={`column-${column.id}`}>{column.title}</h3><p>{column.hint}</p></div>
                    <span>{columnTasks.length}</span>
                  </header>
                  <div className={styles.taskList}>
                    {columnTasks.length === 0 && <p className={styles.columnEmpty}>Chưa có công việc</p>}
                    {columnTasks.map((task) => (
                      <article className={`${styles.taskCard} ${task.status === "done" && !showingArchived ? styles.taskCardDone : ""}`} key={task.task_id}>
                        <div className={styles.taskTopline}>
                          <span className={`${styles.priority} ${styles[task.priority]}`}>{priorityLabel(task.priority)}</span>
                          {task.due_date && <time dateTime={task.due_date}>Hạn {dateLabel(task.due_date)}</time>}
                          {task.status === "done" && !showingArchived && <span className={styles.completedMark}>✓ Đã xong</span>}
                        </div>
                        <h4>{task.title}</h4>
                        {task.description && <p className={styles.taskDescription}>{task.description}</p>}
                        {task.status === "done" && task.completed_at && !showingArchived && <small className={styles.completedAt}>Hoàn tất {completedAtLabel(task.completed_at)}</small>}
                        <div className={styles.taskMeta}>
                          <span className={styles.assigneeAvatar} aria-hidden="true">{(task.assignee_display_name || "?").slice(0, 1).toUpperCase()}</span>
                          <span>{task.assignee_display_name || "Chưa phân công"}</span>
                        </div>
                        {isOwner && canEditTasks && !showingArchived && (
                          <div className={styles.ownerTaskControls}>
                          <form action={updateWorkspaceTaskProgressAction} className={styles.quickCompleteForm}>
                            <input type="hidden" name="expected_user_id" value={user.id} />
                            <input type="hidden" name="workspace_id" value={workspaceId} />
                            <input type="hidden" name="project_id" value={projectId} />
                            <input type="hidden" name="task_id" value={task.task_id} />
                            <input type="hidden" name="status" value={task.status === "done" ? "in_progress" : "done"} />
                            <button type="submit" className={task.status === "done" ? styles.reopenTaskButton : styles.completeTaskButton}>
                              {task.status === "done" ? "↶ Mở lại công việc" : "✓ Đánh dấu hoàn thành"}<PendingMark />
                            </button>
                          </form>
                          <details className={styles.taskEditor}>
                            <summary>Chỉnh sửa</summary>
                            <form action={updateWorkspaceTaskAction} className={styles.editForm}>
                              <input type="hidden" name="expected_user_id" value={user.id} />
                              <input type="hidden" name="workspace_id" value={workspaceId} />
                              <input type="hidden" name="project_id" value={projectId} />
                              <input type="hidden" name="task_id" value={task.task_id} />
                              <label>Tiêu đề<input name="title" required maxLength={160} defaultValue={task.title} /></label>
                              <label>Trạng thái<select name="status" defaultValue={task.status}>{columns.map((option) => <option key={option.id} value={option.id}>{option.title}</option>)}</select></label>
                              <label>Ưu tiên<select name="priority" defaultValue={task.priority}><option value="low">Thấp</option><option value="normal">Bình thường</option><option value="high">Cao</option><option value="urgent">Khẩn cấp</option></select></label>
                              <label>Người phụ trách<select name="assignee_user_id" defaultValue={task.assignee_user_id ?? ""}><option value="">Chưa phân công</option>{members.map((member) => <option key={member.user_id} value={member.user_id}>{member.display_name || member.user_id.slice(0, 8)}</option>)}</select></label>
                              <label>Hạn hoàn thành<input name="due_date" type="date" defaultValue={task.due_date ?? ""} /></label>
                              <label>Mô tả<textarea name="description" rows={2} maxLength={4000} defaultValue={task.description ?? ""} /></label>
                              <button type="submit" className={styles.primaryButton}>Lưu công việc<PendingMark /></button>
                            </form>
                            <form action={archiveWorkspaceTaskAction} className={styles.archiveForm}>
                              <input type="hidden" name="expected_user_id" value={user.id} />
                              <input type="hidden" name="workspace_id" value={workspaceId} />
                              <input type="hidden" name="project_id" value={projectId} />
                              <input type="hidden" name="task_id" value={task.task_id} />
                              <label className={styles.confirmLabel}><input type="checkbox" name="confirm_archive" value="yes" required /> Tôi xác nhận lưu trữ công việc này.</label>
                              <button type="submit" className={styles.dangerButton}>Lưu trữ Task<PendingMark /></button>
                            </form>
                          </details>
                          </div>
                        )}
                        {role === "member" && canEditTasks && !showingArchived && task.assignee_user_id === user.id && (
                          <form action={updateWorkspaceTaskProgressAction} className={styles.progressForm}>
                            <input type="hidden" name="expected_user_id" value={user.id} />
                            <input type="hidden" name="workspace_id" value={workspaceId} />
                            <input type="hidden" name="project_id" value={projectId} />
                            <input type="hidden" name="task_id" value={task.task_id} />
                            <label>Tiến độ của bạn<select name="status" defaultValue={task.status}>
                              {columns.map((option) => <option key={option.id} value={option.id}>{option.title}</option>)}
                            </select></label>
                            <button type="submit" className={styles.primaryButton}>Cập nhật tiến độ<PendingMark /></button>
                          </form>
                        )}
                        {isOwner && canEditTasks && showingArchived && task.archived_at && (
                          <form action={restoreWorkspaceTaskAction} className={styles.archiveForm}>
                            <input type="hidden" name="expected_user_id" value={user.id} />
                            <input type="hidden" name="workspace_id" value={workspaceId} />
                            <input type="hidden" name="project_id" value={projectId} />
                            <input type="hidden" name="task_id" value={task.task_id} />
                            <button type="submit" className={styles.primaryButton}>Khôi phục Task<PendingMark /></button>
                          </form>
                        )}
                        {showingArchived && task.archived_at && <small className={styles.archivedLabel}>Lưu trữ ngày {dateLabel(task.archived_at.slice(0, 10))}</small>}
                      </article>
                    ))}
                  </div>
                </section>
              );
            })}
          </section>
          <footer className={styles.footerNote}>Phân biệt hai trạng thái: <strong>Hoàn thành</strong> nghĩa là công việc đã xong và vẫn nằm ở cột Hoàn thành; <strong>Lưu trữ</strong> là đưa công việc ra khỏi bảng chính, không xóa dữ liệu và chỉ Owner được khôi phục. Member chỉ cập nhật tiến độ công việc được giao cho mình.</footer>
            </>
          )}
        </div>
      </main>
    </>
  );
}

export default function ProjectDetailPage(props: PageProps) {
  return <Suspense fallback={<PrivateLoading current="workspaces" label="Đang tải bảng công việc..." />}><ProjectDetailContent {...props} /></Suspense>;
}
