import Link from "next/link";
import { MainLayout } from "@/components/private/main-layout";
import { WorkspaceSwitcher, type WorkspaceSwitcherItem } from "@/components/workspaces/workspace-switcher";
import styles from "./dashboard.module.css";
import start from "./start.module.css";
import { GuideTour } from "./guide-tour";

type DashboardShellProps = {
  userId: string;
  showGuide: boolean;
  displayName: string | null;
  email: string | null;
  emailConfirmed: boolean;
  profileState: "ready" | "missing" | "error";
  workspaceLoadError: boolean;
  unreadNotificationCount: number | null;
  systemUnreadNotificationCount: number | null;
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
  profileState,
  workspaces,
  tasks,
  unreadNotificationCount,
  systemUnreadNotificationCount,
  workspaceLoadError,
}: DashboardShellProps) {
  const totalUnreadNotificationCount =
    unreadNotificationCount === null || systemUnreadNotificationCount === null
      ? null
      : unreadNotificationCount + systemUnreadNotificationCount;

  const active = workspaces.filter((w) => w.status === "active");
  const first = active[0];
  const task = tasks?.[0];
  const projectsOf = (id: string) => `/workspaces/${id}/projects`;

  // Chỉ chọn MỘT việc quan trọng nhất để người dùng biết bắt đầu từ đâu.
  const next = workspaceLoadError
    ? { title: "Chưa tải được dữ liệu của bạn", text: "Hãy tải lại trang sau ít phút.", href: "/overview", action: "Tải lại" }
    : task
      ? { title: task.title, text: "Đây là việc được giao cho bạn có hạn gần nhất. Mở ra để làm và cập nhật trạng thái.", href: `${projectsOf(task.workspace_id)}/${task.project_id}`, action: "Mở công việc này" }
      : !first && !emailConfirmed
        ? { title: "Xác minh email của bạn", text: "Mở thư xác minh trong hộp thư. Xác minh xong bạn mới tạo được Workspace.", href: "/profile", action: "Xem tài khoản" }
        : !first
          ? { title: "Tạo nhóm làm việc đầu tiên", text: "Nhóm làm việc (Workspace) là nơi chứa dự án, công việc và thành viên.", href: "/workspace#tao-workspace", action: "Tạo Workspace" }
          : { title: `Vào dự án của ${first.name}`, text: "Bạn chưa có việc được giao. Mở danh sách dự án để xem hoặc thêm công việc.", href: projectsOf(first.id), action: "Xem dự án" };

  const steps = [
    { name: "Tạo nhóm", text: "Một Workspace cho mỗi nhóm của bạn.", done: Boolean(first), href: "/workspace#tao-workspace", action: "Tạo Workspace" },
    { name: "Mời người và lập dự án", text: "Mời thành viên, rồi tạo dự án trong nhóm.", done: false, href: first ? projectsOf(first.id) : null, action: "Mở dự án" },
    { name: "Giao và làm việc", text: "Thêm công việc, chọn người làm, kéo theo trạng thái.", done: false, href: first ? `/workspace/${first.id}` : null, action: "Mở nhóm" },
  ];

  return (
      <MainLayout current="dashboard" userId={userId} email={email}>
      <main tabIndex={-1} id="main-content" className={styles.page}>

      <div className={styles.container}>
        <section className={styles.welcome} aria-labelledby="dashboard-title">
          <div>
            <h1 id="dashboard-title">{displayName ? `Chào ${displayName}.` : "Chào bạn."}</h1>
            <p className={styles.lead}>Việc bạn nên làm ngay bây giờ ở ngay bên dưới.</p>
            <GuideTour autoStart={showGuide} />
          </div>
          <span className={styles.welcomeMark} aria-hidden="true"><span className={styles.welcomeMarkText}>ON</span></span>
        </section>

        <section className={start.next} data-tour="next" aria-labelledby="next-heading">
          <div>
            <h2 id="next-heading">{next.title}</h2>
            <p>{next.text}</p>
          </div>
          <Link className={start.go} href={next.href}>{next.action}</Link>
        </section>

        <div className={start.columns}>
          <section className={start.panel} aria-labelledby="tasks-heading" data-tour="tasks">
            <h2 id="tasks-heading">Việc của tôi</h2>
            {tasks === null ? <p role="alert">Chưa tải được danh sách công việc.</p>
              : tasks.length === 0 ? <p>Chưa có việc nào được giao cho bạn.</p>
              : tasks.slice(0, 5).map((item) => (
                <Link className={start.row} key={item.id} href={`${projectsOf(item.workspace_id)}/${item.project_id}`}>
                  <strong>{item.title}</strong>
                  <small>{item.status === "blocked" ? "Đang bị chặn" : item.status === "in_progress" ? "Đang làm" : "Cần làm"}{item.due_date ? `, hạn ${item.due_date.split("-").reverse().join("/")}` : ""}</small>
                </Link>
              ))}
          </section>

          <section className={start.panel} aria-labelledby="workspace-heading" data-tour="groups">
            <h2 id="workspace-heading">Nhóm của tôi</h2>
            {!workspaceLoadError && <WorkspaceSwitcher workspaces={workspaces as WorkspaceSwitcherItem[]} />}
            {workspaceLoadError ? <p role="alert">Không thể tải Workspace và membership.</p>
              : workspaces.length === 0 ? <p>Bạn chưa ở trong nhóm nào.</p>
              : workspaces.slice(0, 5).map((w) => (
                <Link className={start.row} key={w.id} href={`/workspace/${w.id}`}>
                  <strong>{w.name}</strong>
                  <small>{w.role === "owner" ? "Bạn là chủ nhóm" : w.role === "member" ? "Thành viên" : "Chỉ xem"}{w.status === "archived" ? ", đã lưu trữ" : ""}</small>
                </Link>
              ))}
            <Link className={start.more} href="/workspace">Xem tất cả hoặc tạo Workspace</Link>
          </section>
        </div>

        <section className={start.panel} aria-labelledby="how-heading" data-tour="how">
          <h2 id="how-heading">Hệ thống dùng thế nào?</h2>
          <ol className={start.steps}>
            {steps.map((step) => (
              <li key={step.name} data-done={step.done || undefined}>
                <strong>{step.name}{step.done ? " (đã xong)" : ""}</strong>
                <p>{step.text}</p>
                {step.href && !step.done && <Link href={step.href}>{step.action}</Link>}
              </li>
            ))}
          </ol>
        </section>

        <section className={styles.overviewStats} aria-label="Chỉ số tổng quan">
          <article className={styles.overviewStat}><span className={styles.overviewStatLabel}>Tổng Workspace</span><strong className={styles.overviewStatValue}>{workspaces.length}</strong></article>
          <article className={styles.overviewStat}><span className={styles.overviewStatLabel}>Đang hoạt động</span><strong className={styles.overviewStatValue}>{workspaces.filter((workspace) => workspace.status === "active").length}</strong></article>
          <article className={styles.overviewStat}><span className={styles.overviewStatLabel}>Đã lưu trữ</span><strong className={styles.overviewStatValue}>{workspaces.filter((workspace) => workspace.status === "archived").length}</strong></article>
          <article className={styles.overviewStat}><span className={styles.overviewStatLabel}>Chưa đọc</span><strong className={styles.overviewStatValue}>{unreadNotificationCount === null ? "—" : unreadNotificationCount}</strong></article>
        </section>

        <section className={start.panel} aria-labelledby="notifications-heading" data-tour="inbox">
          <h2 id="notifications-heading">{totalUnreadNotificationCount === null ? "Chưa tải được số thông báo" : totalUnreadNotificationCount > 0 ? `${totalUnreadNotificationCount} thông báo chưa đọc` : "Bạn đã đọc hết thông báo"}</h2>
          <p>Workspace: {unreadNotificationCount ?? "chưa tải được"}. Hệ thống: {systemUnreadNotificationCount ?? "chưa tải được"}. Hộp thư gồm thông báo Workspace (lời mời, thành viên) và thông báo hệ thống.</p>
          <Link className={start.more} href="/notifications">Mở thông báo</Link>
        </section>

        <details className={start.account} data-tour="account">
          <summary>Tài khoản và quyền riêng tư</summary>
        <section className={styles.accountPanel} aria-labelledby="account-heading">
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.eyebrow}>TÀI KHOẢN</p>
              <h2 id="account-heading">Thông tin của bạn</h2>
            </div>
            <span className={emailConfirmed ? styles.verified : styles.unverified}>
              {emailConfirmed ? "EMAIL ĐÃ XÁC MINH" : "EMAIL CHƯA XÁC MINH"}
            </span>
          </div>

          <dl className={styles.identityGrid}>
            <div>
              <dt>Tên hiển thị</dt>
              <dd>{profileState === "ready" ? displayName : "Chưa có dữ liệu hồ sơ"}</dd>
            </div>
            <div>
              <dt>Email đăng nhập</dt>
              <dd className={styles.emailValue}>{email ?? "Supabase Auth không cung cấp email cho phiên này"}</dd>
            </div>
          </dl>

          {profileState === "error" && (
            <p className={styles.notice} role="status">
              Chưa đọc được hồ sơ từ Supabase. Thông tin tài khoản vẫn được xác thực từ phiên đăng nhập; hãy mở trang hồ sơ để kiểm tra lại.
            </p>
          )}
          {profileState === "missing" && (
            <p className={styles.notice} role="status">
              Chưa tìm thấy hàng hồ sơ cho tài khoản này. Không có dữ liệu tên hiển thị để trình bày; hãy mở trang hồ sơ để kiểm tra.
            </p>
          )}

          <div className={styles.panelActions}>
            <Link className={styles.primaryAction} href="/profile">Quản lý hồ sơ <span aria-hidden="true">↗</span></Link>
            <Link className={styles.secondaryAction} href="/account/deletion-request">Quyền riêng tư và yêu cầu xóa tài khoản</Link>
          </div>
        </section>

        </details>

        <footer className={styles.footer}>
          <span>OBSIDIAN NETWORK</span>
          <Link href="/workspace">Về Workspace</Link>
        </footer>
      </div>
      </main>
      </MainLayout>
  );
}