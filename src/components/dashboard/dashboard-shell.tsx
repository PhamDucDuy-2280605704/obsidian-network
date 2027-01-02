import Link from "next/link";
import { MainLayout } from "@/components/private/main-layout";
import styles from "./dashboard.module.css";
import start from "./start.module.css";
import { GuideTour } from "./guide-tour";

// OBSIDIAN SIMPLE UX RESTRUCTURE 2027-01-02 / v1.1.0-r2

type DashboardShellProps = {
  userId: string;
  showGuide: boolean;
  displayName: string | null;
  email: string | null;
  emailConfirmed: boolean;
  workspaceLoadError: boolean;
  tasks: Array<{ id: string; title: string; status: string; due_date: string | null; workspace_id: string; project_id: string }> | null;
  workspaces: Array<{
    id: string;
    name: string;
    slug: string;
    status: "active" | "archived";
    role: "owner" | "member" | "viewer";
  }>;
};

export function DashboardShell({
  userId,
  showGuide,
  displayName,
  email,
  emailConfirmed,
  workspaceLoadError,
  workspaces,
  tasks,
}: DashboardShellProps) {
  const activeWorkspaces = workspaces.filter((workspace) => workspace.status === "active");
  const firstWorkspace = activeWorkspaces[0];
  const nextTask = tasks?.[0];
  // Nếu khối ưu tiên đang báo lỗi Workspace thì không bỏ task đầu tiên khỏi danh sách.
  const otherTasks = tasks === null ? [] : (workspaceLoadError ? tasks : tasks.slice(1)).slice(0, 5);
  const projectsOf = (id: string) => `/workspace/${id}/projects`;

  // Chỉ một hành động ưu tiên; các lối vào thường dùng nằm ở hai danh sách bên dưới.
  const next = workspaceLoadError
    ? { title: "Chưa tải được Workspace", text: "Hãy tải lại trang sau ít phút. Quyền truy cập vẫn được kiểm tra ở từng trang đích.", href: "/overview", action: "Tải lại" }
    : tasks === null
      ? { title: "Chưa tải được việc của bạn", text: "Dữ liệu công việc tạm thời chưa sẵn sàng. Hãy tải lại trang để thử lại.", href: "/overview", action: "Tải lại" }
      : nextTask
        ? { title: nextTask.title, text: "Công việc được giao có hạn gần nhất. Mở bảng Project để cập nhật tiến độ.", href: `${projectsOf(nextTask.workspace_id)}/${nextTask.project_id}`, action: "Mở công việc" }
        : !emailConfirmed
          ? { title: "Xác minh email của bạn", text: "Xác minh email trước khi tạo Workspace hoặc gửi lời mời thành viên.", href: "/profile", action: "Xem tài khoản" }
          : !firstWorkspace
            ? { title: "Tạo Workspace đầu tiên", text: "Workspace là nơi tập trung thành viên, Project và công việc của một nhóm.", href: "/workspace#tao-workspace", action: "Tạo Workspace" }
            : { title: `Tiếp tục với ${firstWorkspace.name}`, text: "Bạn chưa có công việc được giao cần xử lý. Mở danh sách Project để theo dõi hoặc tạo mục tiêu mới.", href: projectsOf(firstWorkspace.id), action: "Xem Project" };

  return (
    <MainLayout current="dashboard" userId={userId} email={email}>
      <main tabIndex={-1} id="main-content" className={styles.page}>
        <div className={styles.container}>
          <section className={styles.welcome} aria-labelledby="dashboard-title">
            <div>
              <span className={styles.eyebrow}>OBSIDIAN NETWORK / TỔNG QUAN</span>
              <h1 id="dashboard-title">{displayName ? `Chào ${displayName}.` : "Chào bạn."}</h1>
              <p className={styles.lead}>Mọi việc cần làm và các nhóm của bạn được gom tại đây.</p>
              <GuideTour autoStart={showGuide} />
            </div>
            <span className={styles.welcomeMark} aria-hidden="true"><span className={styles.welcomeMarkText}>ON</span></span>
          </section>

          <section className={start.next} data-tour="next" aria-labelledby="next-heading">
            <div>
              <span className={start.nextLabel}>VIỆC ƯU TIÊN</span>
              <h2 id="next-heading">{next.title}</h2>
              <p>{next.text}</p>
            </div>
            <Link className={start.go} href={next.href}>{next.action}<span aria-hidden="true">↗</span></Link>
          </section>

          <div className={start.columns}>
            <section className={start.panel} aria-labelledby="tasks-heading" data-tour="tasks">
              <div className={start.panelHeading}>
                <h2 id="tasks-heading">Việc của tôi</h2>
                <span>{tasks === null ? "—" : tasks.length}</span>
              </div>
              {tasks === null ? <p role="alert" className={start.emptyText}>Chưa tải được danh sách công việc. Hãy thử tải lại.</p>
                : tasks.length === 0 ? <p className={start.emptyText}>Chưa có công việc nào được giao cho bạn.</p>
                : otherTasks.length === 0 ? <p className={start.emptyText}>Việc ưu tiên đã hiển thị ở trên; hiện không còn công việc nào khác.</p>
                : otherTasks.map((task) => (
                  <Link className={start.row} key={task.id} href={`${projectsOf(task.workspace_id)}/${task.project_id}`}>
                    <strong>{task.title}</strong>
                    <small>{task.status === "blocked" ? "Đang bị chặn" : task.status === "in_progress" ? "Đang thực hiện" : "Cần thực hiện"}{task.due_date ? ` · Hạn ${task.due_date.split("-").reverse().join("/")}` : ""}</small>
                  </Link>
                ))}
            </section>

            <section className={start.panel} aria-labelledby="workspace-heading" data-tour="groups">
              <div className={start.panelHeading}>
                <h2 id="workspace-heading">Workspace của tôi</h2>
                <span>{workspaceLoadError ? "—" : workspaces.length}</span>
              </div>
              {workspaceLoadError ? <p role="alert" className={start.emptyText}>Không thể tải Workspace và quyền thành viên lúc này.</p>
                : workspaces.length === 0 ? <p className={start.emptyText}>Bạn chưa tham gia Workspace nào.</p>
                : workspaces.slice(0, 5).map((workspace) => (
                  <Link className={start.row} key={workspace.id} href={`/workspace/${workspace.id}`}>
                    <strong>{workspace.name}</strong>
                    <small>{workspace.role === "owner" ? "Owner" : workspace.role === "member" ? "Member" : "Viewer"}{workspace.status === "archived" ? " · Đã lưu trữ" : " · Đang hoạt động"}</small>
                  </Link>
                ))}
              {workspaces.length > 5 && (
                <Link className={start.more} href="/workspace">
                  Xem tất cả Workspace ({workspaces.length}) <span aria-hidden="true">→</span>
                </Link>
              )}
            </section>
          </div>

          <footer className={styles.footer}>
            <span>OBSIDIAN NETWORK</span>
          </footer>
        </div>
      </main>
    </MainLayout>
  );
}