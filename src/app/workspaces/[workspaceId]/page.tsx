import { PendingMark } from "@/components/ui/pending-mark";
import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import {
  archiveWorkspaceAction,
  changeWorkspaceMemberRoleAction,
  changeWorkspaceSlugAction,
  createWorkspaceInvitationAction,
  removeWorkspaceMemberAction,
  resendWorkspaceInvitationAction,
  restoreWorkspaceAction,
  revokeWorkspaceInvitationAction,
  transferWorkspaceOwnerAction,
  updateWorkspaceDetailsAction,
} from "@/app/actions/workspaces";
import { SupabaseSetupNotice } from "@/components/auth/supabase-setup-notice";
import { WorkspaceSwitcher, type WorkspaceSwitcherItem } from "@/components/workspaces/workspace-switcher";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import styles from "./workspace.module.css";
import { PrivateTopbar } from "@/components/private/private-topbar";
import { PrivateLoading } from "@/components/private/private-loading";
import { devHint } from "@/lib/supabase/local";

export const metadata: Metadata = {
  title: "Quản lý Workspace",
  robots: { index: false, follow: false },
};

type PageProps = {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<{ status?: string }>;
};

type MemberRow = { user_id: string; display_name: string | null; role: string; joined_at: string };
type InvitationRow = {
  invitation_id: string;
  email_normalized: string;
  role: string;
  created_at: string;
  expires_at: string;
  status: string;
  delivery_status: string;
  sent_at: string | null;
  last_delivery_error_code: string | null;
};

const notices: Record<string, { text: string; kind: "success" | "error" | "info" }> = {
  created: { text: "Workspace đã được tạo và bạn hiện là Owner.", kind: "success" },
  updated: { text: "Thông tin Workspace đã được cập nhật.", kind: "success" },
  "slug-updated": { text: "Slug Workspace đã được thay đổi.", kind: "success" },
  "role-updated": { text: "Vai trò thành viên đã được cập nhật.", kind: "success" },
  "member-removed": { text: "Thành viên đã được gỡ khỏi Workspace này.", kind: "success" },
  "owner-transferred": { text: "Quyền Owner đã được chuyển. Vai trò của Owner cũ đã trở thành Member.", kind: "success" },
  archived: { text: "Workspace đã được lưu trữ. Các lời mời đang chờ đã bị thu hồi.", kind: "success" },
  restored: { text: "Workspace đã được khôi phục.", kind: "success" },
  "invitation-accepted": { text: "Bạn đã tham gia Workspace thành công.", kind: "success" },
  "invitation-sent": { text: "Provider đã chấp nhận yêu cầu gửi email lời mời.", kind: "success" },
  "invitation-failed": { text: "Không gửi được email. Lời mời được giữ ở trạng thái lỗi; Owner có thể gửi lại để tạo token mới.", kind: "error" },
  "invitation-queued": { text: "Lời mời đã tạo nhưng chưa xác nhận được kết quả gửi email. Không coi là đã gửi thành công; hãy gửi lại để tạo token mới.", kind: "info" },
  "invitation-revoked": { text: "Lời mời đã bị thu hồi.", kind: "success" },
  "email-unverified": { text: "Bạn cần xác minh email trước khi quản lý lời mời.", kind: "error" },
  "confirmation-required": { text: "Bạn cần đánh dấu xác nhận trước khi thực hiện thao tác quan trọng.", kind: "error" },
  "invitation-config-required": { text: "Chưa cấu hình WORKSPACE_APP_URL hoặc SUPABASE_SECRET_KEY ở server. Chưa tạo/gửi lời mời.", kind: "error" },
  "invalid-invitation": { text: "Thông tin lời mời không hợp lệ.", kind: "error" },
  "invitation-create-error": { text: devHint("Không thể tạo lời mời. Kiểm tra email trùng, Workspace đang hoạt động và migration 4B.", "Không thể tạo lời mời. Hãy kiểm tra email đã được mời chưa, Workspace đang hoạt động rồi thử lại."), kind: "error" },
  "invitation-resend-error": { text: "Không thể gửi lại lời mời này. Lời mời phải đang chờ hoặc đã hết hạn.", kind: "error" },
  "invitation-revoke-error": { text: "Không thể thu hồi lời mời. Chỉ lời mời đang chờ mới có thể thu hồi.", kind: "error" },
  "update-error": { text: "Không thể cập nhật Workspace. Kiểm tra quyền Owner và trạng thái archive.", kind: "error" },
  "slug-taken": { text: "Slug đã được sử dụng bởi Workspace khác.", kind: "error" },
  "slug-error": { text: "Không thể đổi slug. Kiểm tra định dạng và quyền Owner.", kind: "error" },
  "invalid-slug": { text: "Slug phải dài 3–48 ký tự, chỉ gồm chữ thường ASCII, số và dấu gạch nối đơn.", kind: "error" },
  "invalid-details": { text: "Tên hoặc mô tả Workspace không hợp lệ.", kind: "error" },
  "role-error": { text: "Không thể đổi role. Workspace chỉ có Owner, Member và Viewer.", kind: "error" },
  "remove-error": { text: "Không thể gỡ thành viên. Không thể gỡ Owner hiện tại.", kind: "error" },
  "transfer-error": { text: "Không thể chuyển Owner. Người nhận phải là Member hoặc Viewer trong Workspace này.", kind: "error" },
  "archive-error": { text: "Không thể lưu trữ Workspace. Chỉ Owner của Workspace đang hoạt động được phép.", kind: "error" },
  "restore-error": { text: "Không thể khôi phục Workspace. Chỉ Owner mới được phép.", kind: "error" },
};

function displayDate(value: string) {
  return new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(new Date(value));
}

function invitationStatusLabel(status: string) {
  switch (status) {
    case "pending": return "Đang chờ";
    case "accepted": return "Đã chấp nhận";
    case "revoked": return "Đã thu hồi";
    case "expired": return "Đã hết hạn";
    default: return "Không xác định";
  }
}

function invitationDeliveryLabel(status: string) {
  switch (status) {
    case "queued": return "Chưa xác nhận kết quả gửi";
    case "sent": return "Nhà cung cấp đã chấp nhận yêu cầu";
    case "failed": return "Gửi thất bại";
    default: return "Không xác định";
  }
}

function invitationDeliveryErrorLabel(code: string) {
  switch (code) {
    case "provider_unavailable": return "nhà cung cấp email tạm thời không khả dụng";
    case "rate_limited": return "nhà cung cấp giới hạn tần suất";
    case "invalid_recipient": return "địa chỉ email người nhận không hợp lệ";
    case "unknown": return "lỗi gửi email chưa phân loại";
    default: return "lỗi gửi email";
  }
}

async function WorkspaceDetailPageContent({ params, searchParams }: PageProps) {
  await connection();
  const { workspaceId } = await params;
  const query = await searchParams;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(workspaceId)) notFound();
  if (!isSupabaseConfigured()) return <main tabIndex={-1} id="main-content" className="account-page"><div className="container account-card"><SupabaseSetupNotice /></div></main>;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <main tabIndex={-1} id="main-content" className="account-page"><div className="container account-card"><SupabaseSetupNotice /></div></main>;
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect(`/login?next=${encodeURIComponent(`/workspaces/${workspaceId}`)}`);

  // Năm truy vấn độc lập nên chạy song song. Quyền truy cập vẫn được kiểm tra ngay sau đó (notFound) và
  // list_workspace_members tự từ chối người không phải thành viên ở phía database (lỗi 42501, kết quả bị bỏ).
  const [
    { data: workspace, error: workspaceError },
    { data: membership },
    { data: switcherRows, error: switcherWorkspaceError },
    { data: switcherMemberships, error: switcherMembershipError },
    { data: memberData, error: membersError },
  ] = await Promise.all([
    supabase
      .from("workspaces")
      .select("id,name,slug,description,status,created_at,archived_at")
      .eq("id", workspaceId)
      .maybeSingle(),
    supabase
      .from("workspace_members")
      .select("role,joined_at")
      .eq("workspace_id", workspaceId)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase.from("workspaces").select("id,name,slug,status").order("created_at", { ascending: false }),
    supabase.from("workspace_members").select("workspace_id,role").eq("user_id", user.id),
    supabase.rpc("list_workspace_members", { p_workspace_id: workspaceId }),
  ]);
  // Lỗi dịch vụ khác với "không tồn tại": không hiển thị 404 khi chỉ là sự cố tạm thời.
  if (workspaceError) {
    return (
      <>
        <PrivateTopbar current="workspaces" userId={user.id} email={user.email ?? null} />
        <main tabIndex={-1} id="main-content" className="account-page">
          <div className="container account-card" role="alert">
            <p>
              {devHint(
                "Không thể tải Workspace. Kiểm tra migration và RLS trên Supabase Local.",
                "Không thể tải Workspace lúc này. Hãy thử lại sau ít phút.",
              )}
            </p>
            <p><Link href="/workspaces">← Danh sách Workspace</Link></p>
          </div>
        </main>
      </>
    );
  }
  if (!workspace) notFound();
  if (!membership || !["owner", "member", "viewer"].includes(membership.role)) notFound();
  const switcherLoadError = Boolean(switcherWorkspaceError || switcherMembershipError);
  const switcherRoleByWorkspace = new Map((switcherMemberships ?? []).map((row) => [row.workspace_id, row.role]));
  const switcherWorkspaces: WorkspaceSwitcherItem[] = (switcherRows ?? []).flatMap((row) => {
    const role = switcherRoleByWorkspace.get(row.id);
    if (role !== "owner" && role !== "member" && role !== "viewer") return [];
    return [{
      id: row.id,
      name: row.name,
      slug: row.slug,
      status: row.status as "active" | "archived",
      role,
    }];
  });

  const members = (memberData ?? []) as MemberRow[];
  const isOwner = membership.role === "owner";
  let invitations: InvitationRow[] = [];
  let invitationsError = false;
  if (isOwner) {
    const { data, error } = await supabase.rpc("list_workspace_invitations", { p_workspace_id: workspaceId });
    invitations = (data ?? []) as InvitationRow[];
    invitationsError = Boolean(error);
  }
  const selectableMembers = members.filter((member) => member.user_id !== user.id && ["member", "viewer"].includes(member.role));
  const notice = query.status ? notices[query.status] : undefined;

  return (
    <>
      <PrivateTopbar current="workspaces" userId={user.id} email={user.email ?? null} />
      <main tabIndex={-1} id="main-content" className={`account-page ${styles.workspacePage}`}>
      <div className={`container account-container ${styles.workspaceLayout}`}>
        <aside className={styles.leftRail} aria-label="Điều hướng Workspace">
          <div className={styles.railBrand}>
            <span className={styles.railMark} aria-hidden="true">O</span>
            <span className={styles.railBrandCopy}>
              <small>OBSIDIAN WORKSPACE</small>
              <strong>{workspace.name}</strong>
            </span>
          </div>

          <span className={styles.railSectionLabel}>ĐIỀU HƯỚNG</span>
          <nav className={styles.railNav} aria-label="Mục quản lý Workspace">
            <a className={styles.railLink} href="#workspace-overview">
              <span className={styles.railIcon} aria-hidden="true">⌂</span>
              <span>Tổng quan</span>
            </a>
            <Link className={styles.railLink} href={`/workspaces/${workspaceId}/projects`}>
              <span className={styles.railIcon} aria-hidden="true">◇</span>
              <span>Projects & Tasks</span>
            </Link>
            {isOwner && workspace.status === "active" && (
              <a className={styles.railLink} href="#workspace-settings">
                <span className={styles.railIcon} aria-hidden="true">⚙</span>
                <span>Cài đặt</span>
              </a>
            )}
            <a className={styles.railLink} href="#workspace-members">
              <span className={styles.railIcon} aria-hidden="true">♙</span>
              <span>Thành viên</span>
            </a>
            {isOwner && workspace.status === "active" && (
              <a className={styles.railLink} href="#workspace-invitations">
                <span className={styles.railIcon} aria-hidden="true">＋</span>
                <span>Lời mời</span>
              </a>
            )}
            {isOwner && workspace.status === "active" && selectableMembers.length > 0 && (
              <a className={styles.railLink} href="#workspace-ownership">
                <span className={styles.railIcon} aria-hidden="true">⇄</span>
                <span>Chuyển quyền</span>
              </a>
            )}
            {isOwner && (
              <a className={styles.railLink} href="#workspace-lifecycle">
                <span className={styles.railIcon} aria-hidden="true">◷</span>
                <span>Vòng đời</span>
              </a>
            )}
          </nav>

          <div className={styles.railFooter}>
            <span className={styles.railFooterLabel}>VAI TRÒ CỦA BẠN</span>
            <strong>{isOwner ? "Owner" : membership.role === "member" ? "Member" : "Viewer"}</strong>
            <Link href="/workspaces">Danh sách Workspace <span aria-hidden="true">↗</span></Link>
          </div>
        </aside>

        <div className={styles.mainColumn}>
          <header id="workspace-overview" className={styles.pageHeader}>
          <div>
            <span className="eyebrow">OBSIDIAN NETWORK / WORKSPACE</span>
            <h1>{workspace.name}</h1>
            <p>/{workspace.slug}</p>
          </div>
          <div className={styles.headerActions}>
            <span className={workspace.status === "active" ? styles.activeStatus : styles.archivedStatus}>{workspace.status === "active" ? "ĐANG HOẠT ĐỘNG" : "ĐÃ LƯU TRỮ"}</span>
            <Link href="/workspaces" className="button button--outline button--small">Tất cả Workspace</Link>
          </div>
        </header>

        {notice && <p className={`auth-feedback auth-feedback--${notice.kind}`} role={notice.kind === "error" ? "alert" : "status"}>{notice.text}</p>}

        {switcherLoadError && <p className="auth-feedback auth-feedback--error" role="alert">Không thể tải danh sách Workspace để chuyển ngữ cảnh. Trang hiện tại vẫn được giới hạn theo membership của bạn.</p>}
        {!switcherLoadError && <WorkspaceSwitcher workspaces={switcherWorkspaces} currentWorkspaceId={workspaceId} />}

        <section id="workspace-summary" className={styles.identityCard}>
          <div><span className={styles.label}>VAI TRÒ CỦA BẠN</span><strong>{isOwner ? "Owner" : membership.role === "member" ? "Member" : "Viewer"}</strong><small>Tham gia từ {displayDate(membership.joined_at)}</small></div>
          <div><span className={styles.label}>THÀNH VIÊN</span><strong>{members.length}</strong><small>Thành viên thuộc Workspace này</small></div>
          <div><span className={styles.label}>TẠO NGÀY</span><strong>{displayDate(workspace.created_at)}</strong><small>Mã Workspace: {workspace.id.slice(0, 8)}…</small></div>
        </section>

        {workspace.status === "archived" && <div className={styles.archivedNotice} role="status">Workspace đang lưu trữ. Các lời mời chờ đã bị thu hồi và thao tác ghi thông thường bị khóa.</div>}
        {membersError && <p className="auth-feedback auth-feedback--error" role="alert">Không thể tải danh sách thành viên. Kiểm tra RPC list_workspace_members.</p>}

        {isOwner && workspace.status === "active" && (
          <section id="workspace-settings" className="account-card">
            <div className="account-card-heading"><div><span className="eyebrow">THÔNG TIN</span><h2>Cài đặt Workspace</h2></div><span className="account-status">OWNER ONLY</span></div>
            <form className="auth-form" action={updateWorkspaceDetailsAction}>
              <input type="hidden" name="expected_user_id" value={user.id} /><input type="hidden" name="workspace_id" value={workspaceId} />
              <label className="auth-field"><span>Tên</span><input name="name" defaultValue={workspace.name} required minLength={1} maxLength={100} /></label>
              <label className="auth-field"><span>Mô tả</span><textarea name="description" defaultValue={workspace.description ?? ""} maxLength={500} rows={3} /></label>
              <button className="button button--light" type="submit">Lưu thông tin<PendingMark /></button>
            </form>
            <hr className={styles.separator} />
            <form className="auth-form" action={changeWorkspaceSlugAction}>
              <input type="hidden" name="expected_user_id" value={user.id} /><input type="hidden" name="workspace_id" value={workspaceId} />
              <label className="auth-field"><span>Slug duy nhất</span><input name="slug" defaultValue={workspace.slug} required minLength={3} maxLength={48} pattern="[a-z0-9]+(-[a-z0-9]+)*" /></label>
              <button className="button button--outline" type="submit">Đổi slug<PendingMark /></button>
            </form>
          </section>
        )}

        <section id="workspace-members" className="account-card">
          <div className="account-card-heading"><div><span className="eyebrow">MEMBERSHIP</span><h2>Thành viên Workspace</h2></div><span className="account-status">{members.length} THÀNH VIÊN</span></div>
          <div className={styles.memberList}>
            {members.map((member) => (
              <article className={styles.memberRow} key={member.user_id}>
                <div className={styles.memberIdentity}>
                  <span className={styles.avatar}>{(member.display_name || member.user_id).slice(0, 1).toUpperCase()}</span>
                  <span><strong>{member.display_name || "Chưa có tên hiển thị"}</strong><small>{member.user_id === user.id ? "Bạn" : `ID ${member.user_id.slice(0, 8)}…`} · tham gia {displayDate(member.joined_at)}</small></span>
                </div>
                <span className={member.role === "owner" ? styles.ownerBadge : styles.memberBadge}>{member.role === "owner" ? "OWNER" : member.role.toUpperCase()}</span>
                {isOwner && workspace.status === "active" && member.role !== "owner" && (
                  <div className={styles.memberActions}>
                    <form action={changeWorkspaceMemberRoleAction}>
                      <input type="hidden" name="expected_user_id" value={user.id} /><input type="hidden" name="workspace_id" value={workspaceId} /><input type="hidden" name="target_user_id" value={member.user_id} />
                      <label className={styles.srOnly} htmlFor={`role-${member.user_id}`}>Vai trò của {member.display_name ?? member.user_id}</label>
                      <select id={`role-${member.user_id}`} name="role" defaultValue={member.role}>
                        <option value="member">Member</option><option value="viewer">Viewer</option>
                      </select>
                      <button type="submit" className={styles.smallButton}>Lưu<PendingMark /></button>
                    </form>
                    <form action={removeWorkspaceMemberAction}>
                      <input type="hidden" name="expected_user_id" value={user.id} /><input type="hidden" name="workspace_id" value={workspaceId} /><input type="hidden" name="target_user_id" value={member.user_id} />
                      <label className={styles.confirm}>
                        <input type="checkbox" name="confirm_remove" value="yes" required />
                        Tôi xác nhận gỡ {member.display_name || "thành viên này"} khỏi Workspace.
                      </label>
                      <button type="submit" className={styles.removeButton}>Gỡ thành viên<PendingMark /></button>
                    </form>
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>

        {isOwner && workspace.status === "active" && (
          <section id="workspace-invitations" className="account-card">
            <div className="account-card-heading"><div><span className="eyebrow">INVITATIONS</span><h2>Mời thành viên</h2></div><span className="account-status">OWNER ONLY</span></div>
            <p className={styles.sectionText}>Lời mời có hiệu lực 7 ngày. Người nhận phải đăng nhập bằng chính email đã xác minh trùng với địa chỉ được mời. Resend sẽ tạo token mới và vô hiệu hóa liên kết cũ.</p>
            <form className="auth-form" action={createWorkspaceInvitationAction}>
              <input type="hidden" name="expected_user_id" value={user.id} /><input type="hidden" name="workspace_id" value={workspaceId} />
              <label className="auth-field"><span>Email người nhận</span><input type="email" name="email" required maxLength={254} placeholder="teammate@example.com" /></label>
              <label className="auth-field"><span>Vai trò khi tham gia</span><select name="role" defaultValue="member"><option value="member">Member</option><option value="viewer">Viewer</option></select></label>
              <button className="button button--light" type="submit">Tạo và gửi lời mời<PendingMark /></button>
            </form>
            {invitationsError ? <p className="auth-feedback auth-feedback--error" role="alert">{devHint("Không thể tải invitation. Kiểm tra migration 4B.", "Không thể tải danh sách lời mời lúc này. Hãy tải lại trang sau ít phút.")}</p> : (
              <div className={styles.invitationList}>
                {invitations.length === 0 ? <p className={styles.emptyText}>Chưa có lời mời nào.</p> : invitations.map((invitation) => (
                  <article className={styles.invitationRow} key={invitation.invitation_id}>
                    <div>
                      <strong>{invitation.email_normalized}</strong>
                      <small>{invitation.role.toUpperCase()} · hết hạn {displayDate(invitation.expires_at)}</small>
                      <small>Trạng thái lời mời: {invitationStatusLabel(invitation.status)} · Email: {invitationDeliveryLabel(invitation.delivery_status)}{invitation.last_delivery_error_code ? ` — ${invitationDeliveryErrorLabel(invitation.last_delivery_error_code)}` : ""}</small>
                    </div>
                    <div className={styles.invitationActions}>
                      {workspace.status === "active" && ["pending", "expired"].includes(invitation.status) && (
                        <form action={resendWorkspaceInvitationAction}>
                          <input type="hidden" name="expected_user_id" value={user.id} />
                          <input type="hidden" name="workspace_id" value={workspaceId} />
                          <input type="hidden" name="invitation_id" value={invitation.invitation_id} />
                          <label className={styles.confirm}>
                            <input type="checkbox" name="confirm_resend" value="yes" required />
                            Tôi xác nhận tạo liên kết mới và vô hiệu hóa liên kết cũ.
                          </label>
                          <button className={styles.smallButton} type="submit">Gửi lại lời mời<PendingMark /></button>
                        </form>
                      )}
                      {workspace.status === "active" && invitation.status === "pending" && (
                        <form action={revokeWorkspaceInvitationAction}>
                          <input type="hidden" name="expected_user_id" value={user.id} />
                          <input type="hidden" name="workspace_id" value={workspaceId} />
                          <input type="hidden" name="invitation_id" value={invitation.invitation_id} />
                          <label className={styles.confirm}>
                            <input type="checkbox" name="confirm_revoke" value="yes" required />
                            Tôi xác nhận thu hồi lời mời này.
                          </label>
                          <button className={styles.removeButton} type="submit">Thu hồi lời mời<PendingMark /></button>
                        </form>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {isOwner && workspace.status === "active" && selectableMembers.length > 0 && (
          <section id="workspace-ownership" className="account-card">
            <div className="account-card-heading"><div><span className="eyebrow">OWNERSHIP</span><h2>Chuyển quyền Owner</h2></div><span className="account-status">THAO TÁC QUAN TRỌNG</span></div>
            <p className={styles.sectionText}>Sau khi chuyển, Owner hiện tại trở thành Member. Quyền quản trị Workspace sẽ thuộc về người được chọn.</p>
            <form className="auth-form" action={transferWorkspaceOwnerAction}>
              <input type="hidden" name="expected_user_id" value={user.id} /><input type="hidden" name="workspace_id" value={workspaceId} />
              <label className="auth-field"><span>Owner mới</span><select name="target_user_id" required defaultValue=""><option value="" disabled>Chọn thành viên...</option>{selectableMembers.map((member) => <option value={member.user_id} key={member.user_id}>{member.display_name || member.user_id} — {member.role}</option>)}</select></label>
              <label className={styles.confirm}><input type="checkbox" name="confirm_transfer" value="yes" required /> Tôi hiểu mình sẽ trở thành Member sau khi chuyển quyền.</label>
              <button className="button button--outline" type="submit">Chuyển quyền Owner<PendingMark /></button>
            </form>
          </section>
        )}

        {isOwner && (
          <section id="workspace-lifecycle" className={styles.dangerZone}>
            <div><span className={styles.label}>VÒNG ĐỜI WORKSPACE</span><h2>{workspace.status === "active" ? "Lưu trữ Workspace" : "Khôi phục Workspace"}</h2><p>{workspace.status === "active" ? "Lưu trữ sẽ khóa thao tác ghi và thu hồi tất cả lời mời đang chờ. Dữ liệu và membership được giữ lại." : "Khôi phục sẽ mở lại Workspace. Các invitation đã thu hồi không được khôi phục."}</p></div>
            {workspace.status === "active" ? (
              <form action={archiveWorkspaceAction}><input type="hidden" name="expected_user_id" value={user.id} /><input type="hidden" name="workspace_id" value={workspaceId} /><label className={styles.confirm}><input type="checkbox" name="confirm_archive" value="yes" required /> Tôi xác nhận lưu trữ Workspace này.</label><button className={styles.dangerButton} type="submit">Lưu trữ Workspace<PendingMark /></button></form>
            ) : (
              <form action={restoreWorkspaceAction}><input type="hidden" name="expected_user_id" value={user.id} /><input type="hidden" name="workspace_id" value={workspaceId} /><button className={styles.smallButton} type="submit">Khôi phục Workspace<PendingMark /></button></form>
            )}
          </section>
        )}

          <footer className={styles.footer}><Link href="/workspaces">← Danh sách Workspace</Link><Link href="/dashboard">Tổng quan tài khoản</Link></footer>
        </div>

        <aside className={styles.rightRail} aria-label="Thông tin và quyền truy cập Workspace">
          <section className={styles.contextCard}>
            <div className={styles.contextHeader}>
              <span className={styles.contextEyebrow}>WORKSPACE OVERVIEW</span>
              <span className={workspace.status === "active" ? styles.contextActive : styles.contextArchived}>
                <i aria-hidden="true" />
                {workspace.status === "active" ? "Đang hoạt động" : "Đã lưu trữ"}
              </span>
            </div>
            <h2>{workspace.name}</h2>
            <p className={styles.contextDescription}>{workspace.description || "Workspace chưa có mô tả."}</p>
            <dl className={styles.contextFacts}>
              <div><dt>Vai trò của bạn</dt><dd>{isOwner ? "Owner" : membership.role === "member" ? "Member" : "Viewer"}</dd></div>
              <div><dt>Thành viên</dt><dd>{members.length}</dd></div>
              <div><dt>Ngày tạo</dt><dd>{displayDate(workspace.created_at)}</dd></div>
              <div><dt>Đường dẫn</dt><dd>/{workspace.slug}</dd></div>
              <div><dt>Mã Workspace</dt><dd>{workspace.id.slice(0, 8)}…</dd></div>
            </dl>
          </section>

          <section className={styles.contextCard}>
            <span className={styles.contextEyebrow}>QUYỀN TRUY CẬP</span>
            <div className={styles.contextRole}>{isOwner ? "Workspace Owner" : membership.role === "member" ? "Workspace Member" : "Workspace Viewer"}</div>
            <p className={styles.contextDescription}>
              {isOwner
                ? "Bạn có quyền quản trị Workspace: cập nhật thông tin, quản lý thành viên, lời mời và trạng thái lưu trữ."
                : "Các cài đặt và thao tác quản trị trên trang này chỉ hiển thị với Owner. Liên hệ Owner khi cần thay đổi thông tin hoặc quyền truy cập."}
            </p>
          </section>

          {isOwner && workspace.status === "active" && (
            <section className={styles.contextTip}>
              <span className={styles.contextEyebrow}>INVITATION POLICY</span>
              <h3>Quy tắc lời mời</h3>
              <p>Lời mời có hiệu lực 7 ngày. Người nhận phải đăng nhập bằng đúng email đã xác minh trùng với địa chỉ được mời.</p>
              <a href="#workspace-invitations">Đi đến quản lý lời mời <span aria-hidden="true">↗</span></a>
            </section>
          )}
        </aside>
      </div>
    </main>
    </>
  );
}

export default function WorkspaceDetailPage({ params, searchParams }: PageProps) {
  return (
    <Suspense
      fallback={<PrivateLoading current="workspaces" label="Đang tải Workspace..." />}
    >
      <WorkspaceDetailPageContent
        params={params}
        searchParams={searchParams}
      />
    </Suspense>
  );
}
