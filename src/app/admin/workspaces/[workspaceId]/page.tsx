import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import styles from "@/components/admin/admin.module.css";
import {
  auditActionLabel,
  auditMetadataSummary,
  formatAdminDate,
  isWorkspaceId,
  requirePlatformAdmin,
} from "@/lib/admin/platform-admin";
import { devHint } from "@/lib/supabase/local";

export const metadata: Metadata = {
  title: "Chi tiết Workspace (quản trị)",
  robots: { index: false, follow: false },
};

type PageProps = { params: Promise<{ workspaceId: string }> };

type WorkspaceInfo = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  status: string;
  created_at: string;
  archived_at: string | null;
  member_count: number;
};

type MemberRow = { user_id: string; display_name: string | null; role: string; joined_at: string };

type InvitationRow = {
  invitation_id: string;
  masked_email: string | null;
  role: string;
  status: string;
  created_at: string;
  expires_at: string;
  delivery_status: string | null;
};

type AuditRow = {
  id: string;
  action: string;
  created_at: string;
  actor_display_name: string | null;
  target_display_name: string | null;
  metadata: unknown;
};

const INVITATION_STATUS_LABELS: Record<string, string> = {
  pending: "Đang chờ",
  accepted: "Đã chấp nhận",
  revoked: "Đã thu hồi",
  expired: "Hết hạn",
};

export default async function AdminWorkspaceDetailPage({ params }: PageProps) {
  await connection();
  const { workspaceId } = await params;
  if (!isWorkspaceId(workspaceId)) notFound();

  const { supabase, user } = await requirePlatformAdmin(`/admin/workspaces/${workspaceId}`);

  // Mở Workspace và ghi nhật ký truy cập trong cùng một lệnh phía database.
  const { data: opened, error: openError } = await supabase.rpc("admin_open_workspace", { p_workspace_id: workspaceId });

  if (openError) {
    return (
      <AdminShell
        section="workspaces"
        userId={user.id}
        email={user.email ?? null}
        title="Chi tiết Workspace."
        description="Không thể mở Workspace này lúc này."
      >
        <p className="auth-feedback auth-feedback--error" role="alert">
          {devHint(
            "Không mở được Workspace. Kiểm tra migration Module 6 và hàm admin_open_workspace.",
            "Không mở được Workspace lúc này. Hãy thử lại sau ít phút.",
          )}
        </p>
        <Link className={styles.back} href="/admin/workspaces">← Danh sách Workspace</Link>
      </AdminShell>
    );
  }

  const workspace = (Array.isArray(opened) ? opened[0] : null) as WorkspaceInfo | null;
  if (!workspace) notFound();

  const [membersResult, invitationsResult, auditResult] = await Promise.all([
    supabase.rpc("list_workspace_members", { p_workspace_id: workspaceId }),
    supabase.rpc("admin_list_workspace_invitations", { p_workspace_id: workspaceId }),
    supabase.rpc("admin_list_audit_logs", { p_workspace_id: workspaceId, p_limit: 20, p_offset: 0 }),
  ]);

  const members = (membersResult.data ?? []) as MemberRow[];
  const invitations = (invitationsResult.data ?? []) as InvitationRow[];
  const audit = (auditResult.data ?? []) as AuditRow[];
  const partialError = Boolean(membersResult.error || invitationsResult.error || auditResult.error);

  return (
    <AdminShell
      section="workspaces"
      userId={user.id}
      email={user.email ?? null}
      title={`${workspace.name}.`}
      description={`/${workspace.slug} · ${workspace.status === "active" ? "Đang hoạt động" : "Đã lưu trữ"}`}
    >
      <Link className={styles.back} href="/admin/workspaces">← Danh sách Workspace</Link>

      {partialError && (
        <p className="auth-feedback auth-feedback--error" role="alert">
          {devHint(
            "Một số dữ liệu chưa tải được. Kiểm tra migration Module 6 và các hàm list_workspace_members, admin_list_workspace_invitations, admin_list_audit_logs.",
            "Một số dữ liệu chưa tải được lúc này. Hãy tải lại trang sau ít phút.",
          )}
        </p>
      )}

      <section className={styles.section} aria-labelledby="ws-info">
        <h2 id="ws-info">Thông tin Workspace</h2>
        <dl className={styles.detailGrid}>
          <div><dt>Tên</dt><dd>{workspace.name}</dd></div>
          <div><dt>Slug</dt><dd>/{workspace.slug}</dd></div>
          <div><dt>Trạng thái</dt><dd>{workspace.status === "active" ? "Đang hoạt động" : "Đã lưu trữ"}</dd></div>
          <div><dt>Số thành viên</dt><dd>{workspace.member_count}</dd></div>
          <div><dt>Tạo lúc</dt><dd>{formatAdminDate(workspace.created_at)}</dd></div>
          <div><dt>Lưu trữ lúc</dt><dd>{formatAdminDate(workspace.archived_at)}</dd></div>
          <div><dt>Mô tả</dt><dd>{workspace.description?.trim() ? workspace.description : "Không có mô tả"}</dd></div>
          <div><dt>Mã Workspace</dt><dd>{workspace.id}</dd></div>
        </dl>
      </section>

      <section className={styles.section} aria-labelledby="ws-members">
        <h2 id="ws-members">Thành viên ({members.length})</h2>
        {members.length === 0 ? (
          <p className={styles.empty}>Không có thành viên để hiển thị.</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr><th scope="col">Tên hiển thị</th><th scope="col">Vai trò</th><th scope="col">Tham gia</th></tr>
              </thead>
              <tbody>
                {members.map((member) => (
                  <tr key={member.user_id}>
                    <td>{member.display_name?.trim() || "Chưa đặt tên"}</td>
                    <td><span className={`${styles.chip} ${styles.chipRole}`}>{member.role}</span></td>
                    <td className={styles.cellMuted}>{formatAdminDate(member.joined_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={styles.section} aria-labelledby="ws-invitations">
        <h2 id="ws-invitations">Lời mời ({invitations.length})</h2>
        <p className={styles.cellMuted}>Email người được mời được che một phần để bảo vệ thông tin cá nhân.</p>
        {invitations.length === 0 ? (
          <p className={styles.empty}>Chưa có lời mời nào.</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Email (đã che)</th><th scope="col">Vai trò</th><th scope="col">Trạng thái</th><th scope="col">Hết hạn</th>
                </tr>
              </thead>
              <tbody>
                {invitations.map((invitation) => (
                  <tr key={invitation.invitation_id}>
                    <td>{invitation.masked_email ?? "—"}</td>
                    <td><span className={`${styles.chip} ${styles.chipRole}`}>{invitation.role}</span></td>
                    <td>{INVITATION_STATUS_LABELS[invitation.status] ?? invitation.status}</td>
                    <td className={styles.cellMuted}>{formatAdminDate(invitation.expires_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={styles.section} aria-labelledby="ws-audit">
        <h2 id="ws-audit">Hoạt động gần đây</h2>
        {audit.length === 0 ? (
          <p className={styles.empty}>Chưa có sự kiện kiểm toán.</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr><th scope="col">Sự kiện</th><th scope="col">Chi tiết</th><th scope="col">Người thực hiện</th><th scope="col">Lúc</th></tr>
              </thead>
              <tbody>
                {audit.map((entry) => (
                  <tr key={entry.id}>
                    <td>{auditActionLabel(entry.action)}</td>
                    <td className={styles.cellMuted}>
                      {auditMetadataSummary(entry.action, entry.metadata)}
                      {entry.target_display_name ? ` · Đối tượng: ${entry.target_display_name}` : ""}
                    </td>
                    <td>{entry.actor_display_name ?? <span className={styles.cellMuted}>Thành viên cũ</span>}</td>
                    <td className={styles.cellMuted}>{formatAdminDate(entry.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AdminShell>
  );
}
