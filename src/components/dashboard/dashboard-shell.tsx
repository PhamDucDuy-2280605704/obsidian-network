import Link from "next/link";
import { BrandMark } from "@/components/brand/brand-mark";
import { WorkspaceSwitcher, type WorkspaceSwitcherItem } from "@/components/workspaces/workspace-switcher";
import styles from "./dashboard.module.css";

type DashboardShellProps = {
  displayName: string | null;
  email: string | null;
  emailConfirmed: boolean;
  profileState: "ready" | "missing" | "error";
  workspaceLoadError: boolean;
  unreadNotificationCount: number | null;
  workspaces: Array<{
    id: string;
    name: string;
    slug: string;
    status: "active" | "archived";
    role: "owner" | "member" | "viewer";
  }>;
};

export function DashboardShell({
  displayName,
  email,
  emailConfirmed,
  profileState,
  workspaces,
  unreadNotificationCount,
  workspaceLoadError,
}: DashboardShellProps) {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link className={styles.brand} href="/workspaces" aria-label="OBSIDIAN NETWORK — Trang chủ Workspace">
            <BrandMark />
          </Link>
          <nav className={styles.headerActions} aria-label="Điều hướng Dashboard">
            <span className={styles.accountLabel}>{email ?? "Tài khoản đã đăng nhập"}</span>
            <Link className={styles.homeLink} href="/notifications">
              Thông báo{unreadNotificationCount === null ? "" : unreadNotificationCount > 0 ? ` (${unreadNotificationCount})` : ""}
            </Link>
            <Link className={styles.homeLink} href="/workspaces">Workspace</Link>
          </nav>
        </div>
      </header>

      <div className={styles.container}>
        <section className={styles.welcome} aria-labelledby="dashboard-title">
          <div>
            <p className={styles.eyebrow}>KHÔNG GIAN CÁ NHÂN</p>
            <h1 id="dashboard-title">
              {displayName ? `Chào mừng trở lại, ${displayName}.` : "Chào mừng trở lại."}
            </h1>
            <p className={styles.lead}>
              Đây là nơi tổng hợp thông tin tài khoản và các khu vực làm việc của bạn.
            </p>
          </div>
          <span className={styles.welcomeMark} aria-hidden="true"><span className={styles.welcomeMarkText}>ON</span></span>
        </section>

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
            <Link className={styles.primaryAction} href="/account/profile">Quản lý hồ sơ <span aria-hidden="true">↗</span></Link>
            <Link className={styles.secondaryAction} href="/account/deletion-request">Quyền riêng tư và yêu cầu xóa tài khoản</Link>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="workspace-heading">
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.eyebrow}>MODULE 4</p>
              <h2 id="workspace-heading">Workspace của bạn</h2>
            </div>
            <Link className={styles.secondaryAction} href="/workspaces">Quản lý tất cả <span aria-hidden="true">↗</span></Link>
          </div>
          {!workspaceLoadError && <WorkspaceSwitcher workspaces={workspaces as WorkspaceSwitcherItem[]} />}
          {workspaceLoadError ? (
            <p className={styles.notice} role="alert">Không thể tải Workspace và membership. Dữ liệu tạo mới chưa được hiển thị để tránh nhầm rằng tài khoản chưa tham gia Workspace.</p>
          ) : workspaces.length === 0 ? (
            <div className={styles.dependencyCard}>
              <div className={styles.cardGlyph} aria-hidden="true">W</div>
              <div>
                <h3>Bắt đầu bằng Workspace đầu tiên.</h3>
                <p>Workspace là không gian cộng tác có Owner, Member và Viewer. Bạn cần xác minh email trước khi tạo Workspace.</p>
                <p><Link className={styles.primaryAction} href="/workspaces">Tạo Workspace <span aria-hidden="true">↗</span></Link></p>
              </div>
            </div>
          ) : (
            <div className={styles.workspacePreview}>
              {workspaces.slice(0, 4).map((workspace) => (
                <Link className={styles.quickLink} href={`/workspaces/${workspace.id}`} key={workspace.id}>
                  <span><strong>{workspace.name}</strong><small>/{workspace.slug} · {workspace.role.toUpperCase()} · {workspace.status === "active" ? "Đang hoạt động" : "Đã lưu trữ"}</small></span>
                  <span aria-hidden="true">↗</span>
                </Link>
              ))}
              {workspaces.length > 4 && <p className={styles.notice}>Còn {workspaces.length - 4} Workspace khác trong danh sách.</p>}
            </div>
          )}
        </section>

        <section className={styles.section} aria-labelledby="notifications-heading">
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.eyebrow}>MODULE 5</p>
              <h2 id="notifications-heading">Trung tâm thông báo</h2>
            </div>
            <Link className={styles.secondaryAction} href="/notifications">Mở thông báo <span aria-hidden="true">↗</span></Link>
          </div>
          <div className={styles.dependencyCard}>
            <div className={styles.cardGlyph} aria-hidden="true">N</div>
            <div>
              <h3>{unreadNotificationCount === null ? "Chưa tải được số lượng thông báo." : unreadNotificationCount > 0 ? `Bạn có ${unreadNotificationCount} thông báo chưa đọc.` : "Bạn đã đọc hết thông báo."}</h3>
              <p>Thông báo về lời mời, thay đổi thành viên và hoạt động Workspace được lưu trong hộp thư cá nhân. Bạn có thể lọc, đánh dấu đã đọc và quản lý tùy chỉnh.</p>
              <p><Link className={styles.primaryAction} href="/notifications">Xem tất cả thông báo <span aria-hidden="true">↗</span></Link></p>
            </div>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="quick-links-heading">
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.eyebrow}>ĐIỀU HƯỚNG</p>
              <h2 id="quick-links-heading">Truy cập nhanh</h2>
            </div>
          </div>
          <div className={styles.quickLinks}>
            <Link className={styles.quickLink} href="/account/profile">
              <span><strong>Hồ sơ tài khoản</strong><small>Xem và cập nhật thông tin cá nhân</small></span>
              <span aria-hidden="true">↗</span>
            </Link>
            <Link className={styles.quickLink} href="/account/deletion-request">
              <span><strong>Yêu cầu xóa tài khoản</strong><small>Xem hoặc gửi yêu cầu theo quy trình</small></span>
              <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </section>

        <footer className={styles.footer}>
          <span>OBSIDIAN NETWORK</span>
          <Link href="/workspaces">Về Workspace</Link>
        </footer>
      </div>
    </main>
  );
}