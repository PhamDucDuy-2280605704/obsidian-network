import { Suspense } from "react";
import Link from "next/link";
import { BrandMark } from "@/components/brand/brand-mark";
import { SignOutForm } from "@/components/auth/sign-out-form";
import { Icon } from "@/components/ui/icon";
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

function navClass(current: PrivateSection | undefined, section: PrivateSection) {
  return current === section ? `${styles.link} ${styles.linkActive}` : styles.link;
}

export function PrivateTopbar({ current, userId, email }: PrivateTopbarProps) {
  return (
    <header className={styles.bar}>
      <div className={styles.inner}>
        <Link className={styles.brand} href="/" aria-label="OBSIDIAN NETWORK — Trang chủ">
          <BrandMark />
        </Link>

        <nav className={styles.nav} aria-label="Điều hướng User Portal" data-tour="nav">
          <Link className={navClass(current, "dashboard")} href="/overview" aria-current={current === "dashboard" ? "page" : undefined}>
            <Icon name="dashboard" size={18} /><span>Tổng quan</span>
          </Link>
          <Link className={navClass(current, "workspaces")} href="/workspace" aria-current={current === "workspaces" ? "page" : undefined}>
            <Icon name="workspace" size={18} /><span>Workspace</span>
          </Link>
          <Link className={navClass(current, "notifications")} href="/notifications" aria-current={current === "notifications" ? "page" : undefined}>
            <Icon name="bell" size={18} /><span>Thông báo</span>
            <Suspense fallback={null}><UnreadBadge /></Suspense>
          </Link>
        </nav>

        <div className={styles.account}>
          <details className={styles.accountMenu}>
            <summary aria-label={email ? `Mở menu tài khoản: ${email}` : "Mở menu tài khoản"}>
              <span className={styles.accountAvatar}>{(email?.[0] ?? "U").toUpperCase()}</span>
              <span className={styles.accountEmail}>{email ?? "Tài khoản"}</span>
              <span className={styles.chevron} aria-hidden="true"><Icon name="chevron-down" size={15} /></span>
            </summary>
            <div className={styles.dropdown}>
              <span className={styles.dropdownLabel}>USER PORTAL</span>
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
        <nav className={styles.nav} aria-label="Điều hướng User Portal">
          <Link className={navClass(current, "dashboard")} href="/overview"><Icon name="dashboard" size={18} /><span>Tổng quan</span></Link>
          <Link className={navClass(current, "workspaces")} href="/workspace"><Icon name="workspace" size={18} /><span>Workspace</span></Link>
          <Link className={navClass(current, "notifications")} href="/notifications"><Icon name="bell" size={18} /><span>Thông báo</span></Link>
        </nav>
        <div className={styles.account} aria-hidden="true"><span className={styles.signOutPlaceholder}/></div>
      </div>
    </header>
  );
}
