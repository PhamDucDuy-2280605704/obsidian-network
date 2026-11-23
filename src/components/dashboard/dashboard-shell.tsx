import Link from "next/link";
import { BrandMark } from "@/components/brand/brand-mark";
import styles from "./dashboard.module.css";

type DashboardShellProps = {
  displayName: string | null;
  email: string | null;
  emailConfirmed: boolean;
  profileState: "ready" | "missing" | "error";
};

export function DashboardShell({
  displayName,
  email,
  emailConfirmed,
  profileState,
}: DashboardShellProps) {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link className={styles.brand} href="/" aria-label="OBSIDIAN NETWORK — Trang chủ">
            <BrandMark />
          </Link>
          <nav className={styles.headerActions} aria-label="Điều hướng Dashboard">
            <span className={styles.accountLabel}>{email ?? "Tài khoản đã đăng nhập"}</span>
            <Link className={styles.homeLink} href="/">Trang chủ</Link>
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
              <h2 id="workspace-heading">Workspace</h2>
            </div>
            <span className={styles.comingSoon}>CHƯA TRIỂN KHAI</span>
          </div>
          <div className={styles.dependencyCard}>
            <div className={styles.cardGlyph} aria-hidden="true">W</div>
            <div>
              <h3>Quản lý không gian làm việc sẽ có tại Module 4.</h3>
              <p>
                Schema và chức năng Workspace chưa được triển khai, vì vậy Dashboard chưa thể xác định hoặc thống kê Workspace của tài khoản.
              </p>
            </div>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="notifications-heading">
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.eyebrow}>MODULE 5</p>
              <h2 id="notifications-heading">Thông báo gần đây</h2>
            </div>
            <span className={styles.comingSoon}>CHƯA TRIỂN KHAI</span>
          </div>
          <div className={styles.dependencyCard}>
            <div className={styles.cardGlyph} aria-hidden="true">N</div>
            <div>
              <h3>Trung tâm thông báo sẽ có tại Module 5.</h3>
              <p>
                Hệ thống chưa có notification schema hoặc API. Dashboard không hiển thị số lượng hay nội dung thông báo giả.
              </p>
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
          <Link href="/">Quay về trang chủ</Link>
        </footer>
      </div>
    </main>
  );
}