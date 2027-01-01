import { Suspense } from "react";
import Link from "next/link";
import { BrandMark } from "@/components/brand/brand-mark";
import { SignOutForm } from "@/components/auth/sign-out-form";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import styles from "./private-topbar.module.css";

export type PrivateSection = "dashboard" | "workspaces" | "notifications" | "account";

type PrivateTopbarProps = { current?: PrivateSection; userId: string; email: string | null };

async function loadUnreadCount(): Promise<number> {
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return 0;
    const [{ data: workspaceData, error: workspaceError }, { data: systemData, error: systemError }] = await Promise.all([
      supabase.rpc("count_my_unread_notifications"),
      supabase.rpc("count_my_unread_system_notifications"),
    ]);
    if (workspaceError) return 0;
    const workspaceCount = Number(workspaceData);
    const systemCount = systemError ? 0 : Number(systemData);
    const count = workspaceCount + systemCount;
    return !Number.isFinite(count) || count < 0 ? 0 : count;
  } catch {
    return 0;
  }
}

async function UnreadBadge() {
  const count = await loadUnreadCount();
  if (count <= 0) return null;
  return <span className={styles.badge} aria-label={`${count} thông báo chưa đọc`}>{count > 99 ? "99+" : count}</span>;
}

export function PrivateTopbar({ current, userId, email }: PrivateTopbarProps) {
  return (
    <header className={styles.bar}>
      <div className={styles.inner}>
        <Link className={styles.brand} href="/" aria-label="OBSIDIAN NETWORK — Trang chủ">
          <BrandMark />
        </Link>

        <nav className={styles.nav} aria-label="Điều hướng chính" data-tour="nav">
          <Link className={current === "dashboard" ? `${styles.link} ${styles.linkActive}` : styles.link}
            href="/overview" aria-current={current === "dashboard" ? "page" : undefined}>Việc của tôi</Link>
          <Link className={current === "workspaces" ? `${styles.link} ${styles.linkActive}` : styles.link}
            href="/workspace" aria-current={current === "workspaces" ? "page" : undefined}>Nhóm làm việc</Link>
        </nav>

        <div className={styles.account}>
          <Link className={current === "notifications" ? `${styles.utilityLink} ${styles.utilityLinkActive}` : styles.utilityLink}
            href="/notifications" aria-label="Thông báo" aria-current={current === "notifications" ? "page" : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>
            <Suspense fallback={null}><UnreadBadge /></Suspense>
          </Link>

          <details className={styles.accountMenu}>
            <summary aria-label={email ? `Mở menu tài khoản: ${email}` : "Mở menu tài khoản"}>
              <span className={styles.accountAvatar}>{(email?.[0] ?? "U").toUpperCase()}</span>
              <span className={styles.accountEmail}>{email ?? "Tài khoản"}</span>
              <span className={styles.chevron} aria-hidden="true">▾</span>
            </summary>
            <div className={styles.dropdown}>
              <span className={styles.dropdownLabel}>ĐANG ĐĂNG NHẬP</span>
              <span className={styles.dropdownEmail}>{email ?? "Tài khoản người dùng"}</span>
              <Link href="/profile">Hồ sơ cá nhân</Link>
              <SignOutForm userId={userId} className={styles.signOut} />
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}

export function PrivateTopbarSkeleton({ current }: { current?: PrivateSection }) {
  return (
    <header className={styles.bar}>
      <div className={styles.inner}>
        <Link className={styles.brand} href="/" aria-label="OBSIDIAN NETWORK — Trang chủ"><BrandMark /></Link>
        <nav className={styles.nav} aria-label="Điều hướng chính">
          <Link className={current === "dashboard" ? `${styles.link} ${styles.linkActive}` : styles.link} href="/overview">Việc của tôi</Link>
          <Link className={current === "workspaces" ? `${styles.link} ${styles.linkActive}` : styles.link} href="/workspace">Nhóm làm việc</Link>
        </nav>
        <div className={styles.account} aria-hidden="true"><span className={styles.signOutPlaceholder}/></div>
      </div>
    </header>
  );
}
