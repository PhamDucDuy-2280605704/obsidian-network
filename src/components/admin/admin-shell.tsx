import Link from "next/link";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/brand/brand-mark";
import { AdminSignOutForm } from "@/components/admin/admin-sign-out-form";
import { Icon, type IconName } from "@/components/ui/icon";
import styles from "./admin.module.css";

export type AdminSection = "overview" | "users" | "workspaces" | "notifications" | "settings" | "logs" | "audit" | "access";

type AdminNavItem = { key: AdminSection; href: string; label: string; icon: IconName };
type AdminNavGroup = { label: string; items: readonly AdminNavItem[] };

const NAV_GROUPS: readonly AdminNavGroup[] = [
  {
    label: "TRUNG TÂM",
    items: [{ key: "overview", href: "/admin", label: "Tổng quan", icon: "dashboard" }],
  },
  {
    label: "QUẢN LÝ",
    items: [
      { key: "users", href: "/admin/users", label: "Người dùng", icon: "users" },
      { key: "workspaces", href: "/admin/workspaces", label: "Workspace", icon: "workspace" },
      { key: "notifications", href: "/admin/notifications", label: "Thông báo hệ thống", icon: "megaphone" },
    ],
  },
  {
    label: "HOẠT ĐỘNG",
    items: [{ key: "logs", href: "/admin/logs", label: "Hoạt động", icon: "activity" }],
  },
  {
    label: "HỆ THỐNG",
    items: [{ key: "settings", href: "/admin/settings", label: "Cấu hình hệ thống", icon: "settings" }],
  },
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
  const activeNavKey = section === "audit" || section === "access" ? "logs" : section;
  return (
    <div className={styles.adminRoot}>
      <aside className={styles.sidebar}>
        <Link className={styles.adminBrand} href="/admin" aria-label="OBSIDIAN ADMIN — Tổng quan">
          <BrandMark compact />
          <span><strong>OBSIDIAN</strong><small>ADMIN CONSOLE</small></span>
        </Link>
        <div className={styles.sidebarDivider} />
        <span className={styles.sidebarCaption}>QUẢN TRỊ NỀN TẢNG</span>
        <nav className={styles.sidebarNav} aria-label="Điều hướng Admin Portal">
          {NAV_GROUPS.map((group) => (
            <div className={styles.navGroup} key={group.label}>
              <span className={styles.navGroupLabel}>{group.label}</span>
              <div className={styles.navGroupItems}>
                {group.items.map((item) => (
                  <Link
                    key={item.key}
                    href={item.href}
                    className={activeNavKey === item.key ? `${styles.sidebarLink} ${styles.sidebarLinkActive}` : styles.sidebarLink}
                    title={item.label}
                    aria-current={activeNavKey === item.key ? "page" : undefined}
                  >
                    <Icon name={item.icon} size={18} />
                    <span>{item.label}</span>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className={styles.sidebarFooter}>
          <span className={styles.adminStatus}><i /> ADMIN SESSION ACTIVE</span>
          <span>Quyền quản trị được kiểm tra phía máy chủ.</span>
          <div className={styles.sidebarLinks}>
            <Link href="/">Trang công khai</Link>
            <Link href="/login">Cổng người dùng</Link>
          </div>
        </div>
      </aside>

      <div className={styles.adminMain}>
        <header className={styles.topbar}>
          <div className={styles.topbarContext}>
            <span className={styles.adminPill}>ADMIN</span>
            <span>OBSIDIAN ADMIN <span aria-hidden="true">/</span> CONTROL PLANE</span>
          </div>
          <div className={styles.topbarActions}>
            <Link className={styles.adminBell} href="/admin/notifications" aria-label="Mở thông báo hệ thống">
              <Icon name="bell" size={19} />
            </Link>
          </div>
          <details className={styles.accountMenu}>
            <summary aria-label={email ? `Mở menu Platform Admin: ${email}` : "Mở menu Platform Admin"}>
              <span className={styles.accountAvatar}>A</span>
              <span className={styles.accountIdentity}><strong>{email ?? "Admin"}</strong><small>Platform Administrator</small></span>
              <span aria-hidden="true"><Icon name="chevron-down" size={15} /></span>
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
          {(section === "logs" || section === "audit" || section === "access") && (
            <nav className={styles.subnav} aria-label="Các mục Hoạt động">
              <Link className={styles.subLink} href="/admin/logs" aria-current={section === "logs" ? "page" : undefined}>Nhật ký quản trị</Link>
              <Link className={styles.subLink} href="/admin/audit" aria-current={section === "audit" ? "page" : undefined}>Kiểm toán Workspace</Link>
              <Link className={styles.subLink} href="/admin/access-log" aria-current={section === "access" ? "page" : undefined}>Nhật ký truy cập</Link>
            </nav>
          )}          {children}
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
