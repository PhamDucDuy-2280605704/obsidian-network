import { PendingMark } from "@/components/ui/pending-mark";
import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { createWorkspaceProjectAction } from "@/app/actions/workspace-tasks";
import { PrivateTopbar } from "@/components/private/private-topbar";
import { PrivateLoading } from "@/components/private/private-loading";
import { SupabaseSetupNotice } from "@/components/auth/supabase-setup-notice";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { Suspense } from "react";
import styles from "./projects.module.css";

export const metadata: Metadata = {
  title: "Projects & Tasks",
  robots: { index: false, follow: false },
};

type PageProps = {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<{ status?: string }>;
};

type ProjectRow = {
  project_id: string;
  name: string;
  description: string | null;
  status: "active" | "completed" | "archived";
  due_date: string | null;
  created_at: string;
  updated_at: string;
  task_count: number;
  completed_task_count: number;
};

const notices: Record<string, { text: string; kind: "success" | "error" | "info" }> = {
  "project-created": { text: "Project đã được tạo. Bạn có thể bắt đầu thêm công việc.", kind: "success" },
  "project-updated": { text: "Thông tin Project đã được cập nhật.", kind: "success" },
  "create-project-error": { text: "Không thể tạo Project. Hãy kiểm tra quyền Workspace và migration Tasks & Projects.", kind: "error" },
  "invalid-project": { text: "Tên, mô tả hoặc hạn Project chưa hợp lệ.", kind: "error" },
  "access-denied": { text: "Không thể xác minh quyền truy cập Workspace.", kind: "error" },
  "read-only": { text: "Vai trò Viewer chỉ có quyền xem Projects & Tasks.", kind: "info" },
  "owner-only": { text: "Chỉ Owner của Workspace được tạo hoặc thay đổi thiết lập Project.", kind: "info" },
  "workspace-archived": { text: "Workspace đang lưu trữ; các thao tác ghi đã bị khóa.", kind: "info" },
  "session-changed": { text: "Phiên đăng nhập đã thay đổi. Hãy tải lại trang trước khi thao tác.", kind: "error" },
  "auth-unavailable": { text: "Không thể xác minh vai trò tài khoản lúc này. Hãy thử lại sau ít phút.", kind: "error" },
};

function dateLabel(value: string | null) {
  if (!value) return "Chưa đặt hạn";
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return "Ngày không hợp lệ";
  return new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeZone: "UTC" }).format(parsed);
}

function projectStatusLabel(status: ProjectRow["status"]) {
  switch (status) {
    case "active": return "Đang thực hiện";
    case "completed": return "Hoàn thành";
    case "archived": return "Đã lưu trữ";
  }
}

async function ProjectsPageContent({ params, searchParams }: PageProps) {
  await connection();
  const { workspaceId } = await params;
  const query = await searchParams;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(workspaceId)) notFound();

  if (!isSupabaseConfigured()) {
    return <main id="main-content" tabIndex={-1} className="account-page"><div className="container account-card"><SupabaseSetupNotice /></div></main>;
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return <main id="main-content" tabIndex={-1} className="account-page"><div className="container account-card"><SupabaseSetupNotice /></div></main>;
  }

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect(`/login?next=${encodeURIComponent(`/workspaces/${workspaceId}/projects`)}`);

  const [workspaceResult, membershipResult, projectsResult] = await Promise.all([
    supabase.from("workspaces").select("id,name,slug,status").eq("id", workspaceId).maybeSingle(),
    supabase.from("workspace_members").select("role").eq("workspace_id", workspaceId).eq("user_id", user.id).maybeSingle(),
    supabase.rpc("list_workspace_projects", { p_workspace_id: workspaceId }),
  ]);

  if (workspaceResult.error || membershipResult.error) {
    return <main id="main-content" tabIndex={-1} className="account-page"><div className="container account-card" role="alert">Không thể xác minh Workspace và quyền thành viên lúc này. Hãy tải lại trang sau ít phút.</div></main>;
  }
  if (!workspaceResult.data || !membershipResult.data || !["owner", "member", "viewer"].includes(membershipResult.data.role)) notFound();

  const projectsMigrationMissing = Boolean(projectsResult.error && (
    ["PGRST202", "PGRST205", "42883", "42P01"].includes(projectsResult.error.code ?? "") ||
    /list_workspace_projects|workspace_projects|schema cache/i.test(projectsResult.error.message ?? "")
  ));
  if (projectsMigrationMissing) {
    return (
      <>
        <PrivateTopbar current="workspaces" userId={user.id} email={user.email ?? null} />
        <main id="main-content" tabIndex={-1} className={`account-page ${styles.page}`}>
          <div className={styles.container}>
            <div className="auth-notice" role="status">
              <strong>Projects & Tasks chưa được bật trên Supabase Hosted.</strong>
              <span>
                Database hiện tại chưa có migration <code>20261230100000_workspace_projects_tasks</code>.
                Chưa thể tạo hoặc xem Project. Cần review và áp dụng migration riêng trước khi sử dụng.
              </span>
            </div>
            <p><Link href={`/workspaces/${workspaceId}`}>Quay lại Workspace</Link></p>
          </div>
        </main>
      </>
    );
  }

  const workspace = workspaceResult.data;
  const role = membershipResult.data.role as "owner" | "member" | "viewer";
  const projects = (projectsResult.data ?? []) as ProjectRow[];
  const canManageProjects = !projectsResult.error && workspace.status === "active" && role === "owner";
  const activeCount = projects.filter((project) => project.status === "active").length;
  const completedCount = projects.filter((project) => project.status === "completed").length;
  const totalTasks = projects.reduce((sum, project) => sum + Number(project.task_count ?? 0), 0);
  const doneTasks = projects.reduce((sum, project) => sum + Number(project.completed_task_count ?? 0), 0);
  const notice = query.status ? notices[query.status] : undefined;

  return (
    <>
      <PrivateTopbar current="workspaces" userId={user.id} email={user.email ?? null} />
      <main id="main-content" tabIndex={-1} className={`account-page ${styles.page}`}>
        <div className={styles.container}>
          <nav className={styles.breadcrumb} aria-label="Breadcrumb">
            <Link href="/workspaces">Workspaces</Link><span aria-hidden="true">/</span>
            <Link href={`/workspaces/${workspaceId}`}>{workspace.name}</Link><span aria-hidden="true">/</span>
            <span aria-current="page">Projects & Tasks</span>
          </nav>

          <header className={styles.header}>
            <div>
              <span className={styles.eyebrow}>OBSIDIAN WORKSPACE / DELIVERY</span>
              <h1>Projects & Tasks</h1>
              <p>Chia mục tiêu thành dự án, theo dõi tiến độ và phối hợp công việc trong cùng Workspace.</p>
            </div>
            <div className={styles.headerActions}>
              <span className={workspace.status === "active" ? styles.activeBadge : styles.archivedBadge}>
                {workspace.status === "active" ? "WORKSPACE ACTIVE" : "WORKSPACE ARCHIVED"}
              </span>
              <Link className={styles.secondaryButton} href={`/workspaces/${workspaceId}`}>Quay lại Workspace</Link>
            </div>
          </header>

          {notice && <p className={`auth-feedback auth-feedback--${notice.kind}`} role={notice.kind === "error" ? "alert" : "status"}>{notice.text}</p>}
          {projectsResult.error && <p className="auth-feedback auth-feedback--error" role="alert">Không thể tải danh sách Project. Kiểm tra migration và quyền list_workspace_projects.</p>}

          <section className={styles.stats} aria-label="Tổng quan Projects & Tasks">
            <article><span>PROJECT ĐANG CHẠY</span><strong>{activeCount}</strong><small>Trong Workspace hiện tại</small></article>
            <article><span>PROJECT HOÀN THÀNH</span><strong>{completedCount}</strong><small>Đã đóng mục tiêu</small></article>
            <article><span>TỔNG CÔNG VIỆC</span><strong>{totalTasks}</strong><small>Không tính task đã lưu trữ</small></article>
            <article><span>ĐÃ HOÀN THÀNH</span><strong>{doneTasks}</strong><small>{totalTasks ? `${Math.round((doneTasks / totalTasks) * 100)}% tổng công việc` : "Chưa có công việc"}</small></article>
          </section>

          <div className={styles.sectionHeading}>
            <div><span className={styles.eyebrow}>PROJECT DIRECTORY</span><h2>Dự án trong Workspace</h2></div>
            <span className={styles.rolePill}>{role.toUpperCase()}</span>
          </div>

          {canManageProjects && (
            <details className={styles.createPanel} open={projects.length === 0}>
              <summary><span>Tạo Project mới</span><span aria-hidden="true">＋</span></summary>
              <form action={createWorkspaceProjectAction} className={styles.formGrid}>
                <input type="hidden" name="expected_user_id" value={user.id} />
                <input type="hidden" name="workspace_id" value={workspaceId} />
                <label>Tên Project<input name="name" required maxLength={120} placeholder="Ví dụ: Website launch" /></label>
                <label>Hạn dự kiến<input name="due_date" type="date" /></label>
                <label className={styles.fullWidth}>Mô tả<textarea name="description" rows={3} maxLength={2000} placeholder="Mục tiêu, phạm vi và kết quả mong đợi..." /></label>
                <div className={styles.formActions}><button className={styles.primaryButton} type="submit">Tạo Project <span aria-hidden="true">↗</span><PendingMark /></button></div>
              </form>
            </details>
          )}

          {projectsResult.error ? null : projects.length === 0 ? (
            <section className={styles.emptyState}>
              <span aria-hidden="true">◈</span>
              <h3>Workspace chưa có Project</h3>
              <p>Tạo Project đầu tiên để gom các công việc liên quan và theo dõi tiến độ.</p>
              {!canManageProjects && <small>Chỉ Owner của Workspace được tạo Project. Member tập trung vào công việc được giao.</small>}
            </section>
          ) : (
            <section className={styles.projectGrid} aria-label="Danh sách Project">
              {projects.map((project) => {
                const taskCount = Number(project.task_count ?? 0);
                const completed = Number(project.completed_task_count ?? 0);
                const progress = taskCount ? Math.round((completed / taskCount) * 100) : 0;
                return (
                  <article className={styles.projectCard} key={project.project_id}>
                    <div className={styles.cardTopline}>
                      <span className={project.status === "active" ? styles.projectActive : project.status === "completed" ? styles.projectCompleted : styles.projectArchived}>
                        {projectStatusLabel(project.status)}
                      </span>
                      <span className={styles.cardDate}>{dateLabel(project.due_date)}</span>
                    </div>
                    <h3><Link href={`/workspaces/${workspaceId}/projects/${project.project_id}`}>{project.name}</Link></h3>
                    <p>{project.description || "Chưa có mô tả cho Project này."}</p>
                    <div className={styles.progressMeta}><span>{completed}/{taskCount} công việc hoàn thành</span><strong>{progress}%</strong></div>
                    <div className={styles.progressTrack} role="progressbar" aria-label={`Tiến độ ${project.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><span style={{ width: `${progress}%` }} /></div>
                    <div className={styles.cardFooter}>
                      <span>Cập nhật {new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(new Date(project.updated_at))}</span>
                      <Link href={`/workspaces/${workspaceId}/projects/${project.project_id}`}>Mở Project <span aria-hidden="true">↗</span></Link>
                    </div>
                  </article>
                );
              })}
            </section>
          )}
          <footer className={styles.footerNote}>Dữ liệu chỉ hiển thị trong Workspace hiện tại. Owner quản lý Project; Member phối hợp thực hiện công việc; Viewer chỉ xem.</footer>
        </div>
      </main>
    </>
  );
}

export default function ProjectsPage(props: PageProps) {
  return <Suspense fallback={<PrivateLoading current="workspaces" label="Đang tải Projects & Tasks..." />}><ProjectsPageContent {...props} /></Suspense>;
}
