import { PendingMark } from "@/components/ui/pending-mark";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { SupabaseSetupNotice } from "@/components/auth/supabase-setup-notice";
import { markAllNotificationsReadAction, markNotificationReadAction, markSystemNotificationReadAction } from "@/app/actions/notifications";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import styles from "./notifications.module.css";
import { MainLayout } from "@/components/private/main-layout";
import privateScale from "@/components/private/private-scale.module.css";
import { devHint } from "@/lib/supabase/local";

export const metadata: Metadata = {
  title: "Thông báo",
  robots: { index: false, follow: false },
};

const PAGE_SIZE = 20;
const SYSTEM_NOTIFICATION_LIMIT = 100;
const filters = [
  { value: "all", label: "Tất cả" },
  { value: "unread", label: "Chưa đọc" },
  { value: "read", label: "Đã đọc" },
  { value: "invitations", label: "Lời mời" },
  { value: "workspace", label: "Workspace" },
  { value: "security", label: "Bảo mật & quyền" },
  { value: "system", label: "Hệ thống" },
] as const;

// Các sự kiện mà người nhận có thể không còn (hoặc chưa có) quyền vào Workspace nên không gắn link:
// trang chi tiết trả 404 cho người không phải thành viên, và lời mời cần token trong email.
const EVENTS_WITHOUT_WORKSPACE_LINK = new Set(["member_removed", "invitation_revoked", "invitation_received"]);
const WORKSPACE_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function canLinkToWorkspace(notification: { event_type: string; workspace_id: string }): boolean {
  return !EVENTS_WITHOUT_WORKSPACE_LINK.has(notification.event_type) && WORKSPACE_ID_PATTERN.test(notification.workspace_id);
}

type NotificationRow = {
  notification_id: string;
  event_id: string;
  workspace_id: string;
  workspace_name: string;
  event_type: string;
  category: "invitations" | "workspace" | "security";
  title: string;
  body: string;
  actor_user_id: string | null;
  created_at: string;
  read_at: string | null;
};

type SystemNotificationRow = {
  id: string;
  title: string;
  content: string;
  is_system: boolean;
  created_at: string;
  is_read: boolean;
};

type PageProps = {
  searchParams: Promise<{
    filter?: string;
    before_created_at?: string;
    before_id?: string;
    status?: string;
  }>;
};

function displayDate(value: string) {
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(value));
}

function safeFilter(value: string | undefined) {
  return filters.some((filter) => filter.value === value) ? value! : "all";
}

export default async function NotificationsPage({ searchParams }: PageProps) {
  await connection();
  const query = await searchParams;
  const filter = safeFilter(query.filter);
  const cursorDate = query.before_created_at;
  const cursorId = query.before_id;
  const validCursor = Boolean(
    cursorDate && cursorId && !Number.isNaN(Date.parse(cursorDate)) && WORKSPACE_ID_PATTERN.test(cursorId),
  );
  const showWorkspaceNotifications = filter !== "system";
  const showSystemNotifications = ["all", "unread", "read", "system"].includes(filter);
  const rpcFilter = filter === "system" ? "all" : filter;

  if (!isSupabaseConfigured()) {
    return <main tabIndex={-1} id="main-content" className="account-page"><div className="container account-card"><SupabaseSetupNotice /></div></main>;
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return <main tabIndex={-1} id="main-content" className="account-page"><div className="container account-card"><SupabaseSetupNotice /></div></main>;
  }
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login?next=%2Fnotifications");

  const [
    { data, error },
    { data: unreadData, error: unreadError },
    { data: systemData, error: systemError },
    { data: systemUnreadData, error: systemUnreadError },
  ] = await Promise.all([
    supabase.rpc("list_my_notifications", {
      p_limit: PAGE_SIZE,
      p_before_created_at: validCursor && showWorkspaceNotifications ? cursorDate : null,
      p_before_id: validCursor && showWorkspaceNotifications ? cursorId : null,
      p_filter: rpcFilter,
    }),
    supabase.rpc("count_my_unread_notifications"),
    supabase.rpc("list_my_system_notifications", { p_limit: SYSTEM_NOTIFICATION_LIMIT }),
    supabase.rpc("count_my_unread_system_notifications"),
  ]);

  const notifications = showWorkspaceNotifications ? ((data ?? []) as NotificationRow[]) : [];
  const systemNotifications = showSystemNotifications ? ((systemData ?? []) as SystemNotificationRow[]) : [];
  const unreadCount = typeof unreadData === "number" ? unreadData : 0;
  const systemUnreadCount = typeof systemUnreadData === "number" ? systemUnreadData : 0;
  const totalUnreadCount = unreadCount + systemUnreadCount;
  const visibleSystemNotifications = systemNotifications.filter((item) => {
    if (filter === "unread") return !item.is_read;
    if (filter === "read") return item.is_read;
    return true;
  });
  const last = notifications.at(-1);
  const nextHref = showWorkspaceNotifications && last && notifications.length === PAGE_SIZE
    ? `/notifications?filter=${filter}&before_created_at=${encodeURIComponent(last.created_at)}&before_id=${last.notification_id}`
    : null;
  const status = query.status;
  const workspaceErrorVisible = showWorkspaceNotifications && error;
  const systemErrorVisible = showSystemNotifications && systemError;

  return (
    <MainLayout current="notifications" userId={user.id} email={user.email ?? null}>
      <main tabIndex={-1} id="main-content" className={`account-page ${privateScale.scale}`}>
        <div className={`container ${styles.container}`}>
          <header className={styles.header}>
            <div>
              <span className="eyebrow">OBSIDIAN NETWORK / THÔNG BÁO</span>
              <h1>Thông báo</h1>
              <p>Theo dõi lời mời, thay đổi thành viên, hoạt động Workspace và thông báo hệ thống dành cho tài khoản của bạn.</p>
            </div>
            <div className={styles.headerActions}>
              <Link className="button button--outline button--small" href="/overview">Tổng quan</Link>
              <Link className="button button--outline button--small" href="/notifications/preferences">Tùy chỉnh</Link>
            </div>
          </header>

          {status === "session-changed" && <p className="auth-feedback auth-feedback--error" role="alert">Phiên đăng nhập đã thay đổi. Hãy tải lại trang.</p>}
          {status === "invalid-notification" && <p className="auth-feedback auth-feedback--error" role="alert">Thông báo không hợp lệ.</p>}
          {status === "notification-read-error" && <p className="auth-feedback auth-feedback--error" role="alert">Không thể cập nhật trạng thái thông báo. Có thể thông báo không thuộc tài khoản này.</p>}

          <section className={styles.summary} aria-label="Tổng quan thông báo">
            <div><span>CHƯA ĐỌC — TỔNG CỘNG</span><strong>{unreadError || systemUnreadError ? "—" : totalUnreadCount}</strong></div>
            <div><span>WORKSPACE CHƯA ĐỌC</span><strong>{unreadError ? "—" : unreadCount}</strong></div>
            <div><span>HỆ THỐNG CHƯA ĐỌC</span><strong>{systemUnreadError ? "—" : systemUnreadCount}</strong></div>
            <div><span>WORKSPACE TRANG NÀY</span><strong>{showWorkspaceNotifications ? notifications.length : "—"}</strong></div>
            {unreadCount > 0 && showWorkspaceNotifications && ["all", "unread"].includes(filter) && (
              <form action={markAllNotificationsReadAction}>
                <input type="hidden" name="expected_user_id" value={user.id} />
                <input type="hidden" name="return_filter" value={filter} />
                <button type="submit" className="button button--light button--small">Đánh dấu tất cả thông báo Workspace đã đọc<PendingMark /></button>
              </form>
            )}
          </section>

          <nav className={styles.filters} aria-label="Lọc thông báo">
            {filters.map((item) => (
              <Link
                key={item.value}
                href={`/notifications?filter=${item.value}`}
                className={filter === item.value ? styles.filterActive : styles.filter}
                aria-current={filter === item.value ? "page" : undefined}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          {systemErrorVisible ? (
            <p className="auth-feedback auth-feedback--error" role="alert">Không thể tải thông báo hệ thống lúc này. Hãy thử lại sau.</p>
          ) : visibleSystemNotifications.length > 0 ? (
            <section className={styles.list} aria-label="Thông báo hệ thống">
              <div>
                <h2>Thông báo hệ thống</h2>
                <p className="auth-feedback auth-feedback--info">Thông báo do Platform Admin gửi; chỉ thông báo dành cho toàn hệ thống hoặc tài khoản của bạn mới xuất hiện tại đây.</p>
              </div>
              {visibleSystemNotifications.map((item) => (
                <article className={`${styles.item} ${item.is_read ? styles.read : styles.unread}`} key={item.id}>
                  <span className={styles.category}>HỆ THỐNG</span>
                  <div className={styles.itemContent}>
                    <div className={styles.itemHeading}>
                      <h2>{item.title}</h2>
                      {!item.is_read && <span className={styles.unreadDot} aria-label="Chưa đọc" />}
                    </div>
                    <p>{item.content}</p>
                    <div className={styles.itemMeta}><span>OBSIDIAN ADMIN</span><time dateTime={item.created_at}>{displayDate(item.created_at)}</time></div>
                  </div>
                  {!item.is_read && (
                    <form action={markSystemNotificationReadAction}>
                      <input type="hidden" name="expected_user_id" value={user.id} />
                      <input type="hidden" name="notification_id" value={item.id} />
                      <input type="hidden" name="return_filter" value={filter} />
                      <button type="submit" className={styles.readButton}>Đánh dấu đã đọc<PendingMark /></button>
                    </form>
                  )}
                </article>
              ))}
              {systemNotifications.length === SYSTEM_NOTIFICATION_LIMIT && (
                <p className="auth-feedback auth-feedback--info">Danh sách tải tối đa 100 thông báo hệ thống mới nhất trong một lượt.</p>
              )}
            </section>
          ) : null}

          {filter === "system" ? (
            !systemError && visibleSystemNotifications.length === 0 ? (
              <section className={styles.empty}>
                <span aria-hidden="true" className={styles.emptyMark}>N</span>
                <h2>Chưa có thông báo hệ thống trong bộ lọc này</h2>
                <p>Khi Platform Admin gửi thông báo toàn hệ thống hoặc dành riêng cho bạn, nội dung sẽ xuất hiện tại đây.</p>
              </section>
            ) : null
          ) : workspaceErrorVisible ? (
            <section className={styles.empty} role="alert">
              <h2>Chưa tải được thông báo Workspace</h2>
              <p>{devHint("Kiểm tra migration Module 5 và các RPC notification trên Supabase Local.", "Hãy tải lại trang sau ít phút.")}</p>
            </section>
          ) : notifications.length === 0 ? (visibleSystemNotifications.length === 0 ? (
            !showSystemNotifications || !systemError ? (
              <section className={styles.empty}>
                <span aria-hidden="true" className={styles.emptyMark}>N</span>
                <h2>Không có thông báo trong bộ lọc này</h2>
                <p>Khi có lời mời hoặc thay đổi Workspace liên quan đến bạn, thông báo sẽ xuất hiện tại đây.</p>
              </section>
            ) : null
          ) : null) : (
            <section className={styles.list} aria-label="Danh sách thông báo Workspace">
              <h2>Thông báo Workspace</h2>
              {notifications.map((notification) => (
                <article className={`${styles.item} ${notification.read_at ? styles.read : styles.unread}`} key={notification.notification_id}>
                  <span className={`${styles.category} ${styles[`category_${notification.category}`]}`}>
                    {notification.category === "invitations" ? "LỜI MỜI" : notification.category === "security" ? "BẢO MẬT & QUYỀN" : "WORKSPACE"}
                  </span>
                  <div className={styles.itemContent}>
                    <div className={styles.itemHeading}>
                      <h2>{notification.title}</h2>
                      {!notification.read_at && <span className={styles.unreadDot} aria-label="Chưa đọc" />}
                    </div>
                    <p>{notification.body}</p>
                    <div className={styles.itemMeta}>
                      {canLinkToWorkspace(notification) ? (
                        <Link className="text-link" href={`/workspaces/${notification.workspace_id}`}>{notification.workspace_name}</Link>
                      ) : (
                        <span>{notification.workspace_name}</span>
                      )}
                      <time dateTime={notification.created_at}>{displayDate(notification.created_at)}</time>
                    </div>
                  </div>
                  {!notification.read_at && (
                    <form action={markNotificationReadAction}>
                      <input type="hidden" name="expected_user_id" value={user.id} />
                      <input type="hidden" name="notification_id" value={notification.notification_id} />
                      <input type="hidden" name="return_filter" value={filter} />
                      <button type="submit" className={styles.readButton}>Đánh dấu đã đọc<PendingMark /></button>
                    </form>
                  )}
                </article>
              ))}
            </section>
          )}

          {nextHref && <div className={styles.pagination}><Link href={nextHref} className="button button--outline">Tải thêm thông báo Workspace</Link></div>}
          <footer className={styles.footer}><Link href="/overview">← Quay lại Tổng quan</Link><span>{user.email ?? "Tài khoản"}</span></footer>
        </div>
      </main>
    </MainLayout>
  );
}
