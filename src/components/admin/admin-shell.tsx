import Link from "next/link";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/brand/brand-mark";
import { AdminSignOutForm } from "@/components/admin/admin-sign-out-form";
import styles from "./admin.module.css";

export type AdminSection = "overview" | "users" | "workspaces" | "notifications" | "settings" | "logs" | "audit" | "access";

const NAV_ITEMS: ReadonlyArray<{ key: AdminSection; href: string; label: string; glyph: string }> = [
  { key: "overview", href: "/admin", label: "Tổng quan", glyph: "◈" },
  { key: "users", href: "/admin/users", label: "Người dùng", glyph: "◎" },
  { key: "workspaces", href: "/admin/workspaces", label: "Workspace", glyph: "◇" },
  { key: "notifications", href: "/admin/notifications", label: "Thông báo", glyph: "◉" },
  { key: "settings", href: "/admin/settings", label: "Cấu hình", glyph: "⚙" },
  { key: "logs", href: "/admin/logs", label: "Nhật ký", glyph: "≋" },
];

type AdminShellProps = {
  section: AdminSection;
  userId: string;
  email: string | null;
  title: string;
  description: string;
  children: ReactNode;
};

export function AdminShell({ section, userId, email, title, description, children }: AdminShellProps) {
  const activeKey: AdminSection = section === "audit" || section === "access" ? "logs" : section;
  return (
    <div className={styles.adminRoot}>
      <aside className={styles.sidebar}>
        <Link className={styles.adminBrand} href="/admin" aria-label="OBSIDIAN ADMIN — Tổng quan">
          <BrandMark compact />
          <span><strong>OBSIDIAN</strong><small>ADMIN CONSOLE</small></span>
        </Link>
        <div className={styles.sidebarDivider} />
        <span className={styles.sidebarCaption}>QUẢN TRỊ NỀN TẢNG</span>
        <nav className={styles.sidebarNav} aria-label="Điều hướng Admin">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              className={activeKey === item.key ? `${styles.sidebarLink} ${styles.sidebarLinkActive}` : styles.sidebarLink}
              title={item.label}
              aria-current={activeKey === item.key ? "page" : undefined}
            >
              <span aria-hidden="true">{item.glyph}</span>{item.label}
            </Link>
          ))}
        </nav>
        <div className={styles.sidebarFooter}>
          <span className={styles.adminStatus}><i /> ADMIN SESSION ACTIVE</span>
          <span>Quyền quản trị được kiểm tra phía máy chủ.</span>
        </div>
      </aside>

      <div className={styles.adminMain}>
        <header className={styles.topbar}>
          <div className={styles.topbarContext}>
            <span className={styles.adminPill}>ADMIN</span>
            <span>OBSIDIAN ADMIN <span aria-hidden="true">/</span> CONTROL PLANE</span>
          </div>
          <div className={styles.topbarActions}>
            <Link className={styles.adminBell} href="/admin/notifications" aria-label="Thông báo hệ thống"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg></Link>
          </div>
          <details className={styles.accountMenu}>
            <summary aria-label={email ? `Mở menu Platform Admin: ${email}` : "Mở menu Platform Admin"}>
              <span className={styles.accountAvatar}>A</span>
              <span className={styles.accountIdentity}><strong>{email ?? "Admin"}</strong><small>Platform Administrator</small></span>
              <span aria-hidden="true">▾</span>
            </summary>
            <div className={styles.accountDropdown}>
              <span className={styles.dropdownEmail}>{email ?? "Admin"}</span>
              <Link className={styles.dropdownLink} href="/admin/profile">Hồ sơ Admin</Link>
              <AdminSignOutForm userId={userId} />
            </div>
          </details>
        </header>

        <main tabIndex={-1} id="main-content" className={styles.content}>
          <header className={styles.pageHeading}>
            <div>
              <span className={styles.pageEyebrow}>OBSIDIAN ADMIN / {section.toUpperCase()}</span>
              <h1>{title}</h1>
              <p>{description}</p>
            </div>
          </header>
          {children}
        </main>
      </div>
    </div>
  );
}

type AdminPagerProps = { basePath: string; params?: Record<string, string | undefined>; page: number; pageSize: number; total: number };
export function AdminPager({ basePath, params = {}, page, pageSize, total }: AdminPagerProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const href = (target: number) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) if (value) search.set(key, value);
    if (target > 1) search.set("page", String(target));
    const query = search.toString();
    return query ? `${basePath}?${query}` : basePath;
  };
  return (
    <div className={styles.pager}>
      <span>Trang {Math.min(page, totalPages)} / {totalPages} · {total} kết quả</span>
      <span className={styles.pagerLinks}>
        <Link className={page <= 1 ? `${styles.pagerLink} ${styles.pagerDisabled}` : styles.pagerLink} href={href(page - 1)} aria-disabled={page <= 1}>← Trước</Link>
        <Link className={page >= totalPages ? `${styles.pagerLink} ${styles.pagerDisabled}` : styles.pagerLink} href={href(page + 1)} aria-disabled={page >= totalPages}>Sau →</Link>
      </span>
    </div>
  );
}
