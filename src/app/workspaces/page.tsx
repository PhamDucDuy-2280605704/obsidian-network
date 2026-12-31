
import { PendingMark } from "@/components/ui/pending-mark";
import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createWorkspaceAction } from "@/app/actions/workspaces";
import { SupabaseSetupNotice } from "@/components/auth/supabase-setup-notice";
import {
  WorkspaceList,
  type WorkspaceListItem,
} from "@/components/workspaces/workspace-list";
import {
  WorkspaceSwitcher,
  type WorkspaceSwitcherItem,
} from "@/components/workspaces/workspace-switcher";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { PrivateTopbar } from "@/components/private/private-topbar";
import privateScale from "@/components/private/private-scale.module.css";
import pageStyles from "@/components/workspaces/workspace-page.module.css";
import { PrivateLoading } from "@/components/private/private-loading";
import { devHint } from "@/lib/supabase/local";

export const metadata: Metadata = {
  title: "Workspace của bạn",
  robots: { index: false, follow: false },
};

type PageProps = {
  searchParams: Promise<{ status?: string }>;
};

const messages: Record<
  string,
  { text: string; kind: "success" | "error" | "info" }
> = {
  "email-unverified": {
    text: "Anh/chị cần xác minh email trước khi tạo Workspace.",
    kind: "error",
  },
  "invalid-workspace": {
    text: "Tên hoặc mô tả chưa hợp lệ. Slug sau chuẩn hóa cần 3–48 ký tự chữ thường, số và dấu gạch nối.",
    kind: "error",
  },
  "slug-taken": {
    text: "Slug này đã được sử dụng. Hãy chọn slug khác.",
    kind: "error",
  },
  "create-error": {
    text: devHint("Không thể tạo Workspace. Kiểm tra migration Module 4 và quyền truy cập Supabase Local.", "Không thể tạo Workspace lúc này. Hãy thử lại sau ít phút."),
    kind: "error",
  },
  created: {
    text: "Workspace đã được tạo.",
    kind: "success",
  },
};

async function WorkspacesPageContent({ searchParams }: PageProps) {
  await connection();

  const params = await searchParams;

  if (!isSupabaseConfigured()) {
    return (
      <main tabIndex={-1} id="main-content" className="account-page">
        <div className="container account-card">
          <SupabaseSetupNotice />
        </div>
      </main>
    );
  }

  const supabase = await createSupabaseServerClient();

  if (!supabase) {
    return (
      <main tabIndex={-1} id="main-content" className="account-page">
        <div className="container account-card">
          <SupabaseSetupNotice />
        </div>
      </main>
    );
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/login?next=%2Fworkspaces");
  }

  // Hai truy vấn độc lập nên chạy song song.
  const [
    { data: rows, error },
    { data: membershipRows, error: membershipError },
  ] = await Promise.all([
    supabase
      .from("workspaces")
      .select("id,name,slug,description,status,created_at")
      .order("created_at", { ascending: false }),
    supabase.from("workspace_members").select("workspace_id,role").eq("user_id", user.id),
  ]);

  const roleByWorkspace = new Map(
    (membershipRows ?? []).map((membership) => [
      membership.workspace_id,
      membership.role,
    ]),
  );

  const workspaces: WorkspaceListItem[] = (rows ?? []).flatMap(
    (workspace) => {
      const role = roleByWorkspace.get(workspace.id);

      if (
        role !== "owner" &&
        role !== "member" &&
        role !== "viewer"
      ) {
        return [];
      }

      return [
        {
          id: workspace.id,
          name: workspace.name,
          slug: workspace.slug,
          description: workspace.description,
          status: workspace.status,
          created_at: workspace.created_at,
          role,
        },
      ];
    },
  );

  const notice = params.status
    ? messages[params.status]
    : undefined;

  const activeCount = workspaces.filter((workspace) => workspace.status === "active").length;
  const archivedCount = workspaces.length - activeCount;
  const ownerCount = workspaces.filter((workspace) => workspace.role === "owner").length;

  return (
    <>
      <PrivateTopbar current="workspaces" userId={user.id} email={user.email ?? null} />
      <main tabIndex={-1} id="main-content" className={`account-page ${privateScale.scale}`}>
        <div className="container account-container" style={{ maxWidth: 1180 }}>
          <header className="account-heading">
            <span className="eyebrow">OBSIDIAN NETWORK / WORKSPACE</span>

            <h1>Không gian làm việc.</h1>

            <p>
              Quản lý các Workspace mà bạn sở hữu hoặc tham gia.
              Mỗi Workspace có một Owner duy nhất và hai vai trò
              thành viên là Member, Viewer.
            </p>

            <div className={pageStyles.heroActions}>
              <a className="button button--light" href="#tao-workspace">
                Tạo Workspace <span aria-hidden="true">↗</span>
              </a>
            </div>
          </header>

          {notice && (
            <p
              className={`auth-feedback auth-feedback--${notice.kind}`}
              role={notice.kind === "error" ? "alert" : "status"}
            >
              {notice.text}
            </p>
          )}

          {(error || membershipError) && (
            <p className="auth-feedback auth-feedback--error" role="alert">
              {devHint("Không thể tải đầy đủ Workspace và membership. Hãy kiểm tra migration, grants và RLS trên Supabase Local.", "Không thể tải đầy đủ Workspace lúc này. Hãy tải lại trang sau ít phút.")}
            </p>
          )}

          <ul className={pageStyles.stats} aria-label="Tổng quan Workspace của bạn">
            <li className={pageStyles.stat}>
              <span className={pageStyles.statLabel}>Tổng Workspace</span>
              <span className={pageStyles.statValue}>{workspaces.length}</span>
              <span className={pageStyles.statHint}>bạn sở hữu hoặc tham gia</span>
            </li>
            <li className={pageStyles.stat}>
              <span className={pageStyles.statLabel}>Đang hoạt động</span>
              <span className={pageStyles.statValue}>{activeCount}</span>
              <span className={pageStyles.statHint}>có thể cộng tác</span>
            </li>
            <li className={pageStyles.stat}>
              <span className={pageStyles.statLabel}>Đã lưu trữ</span>
              <span className={pageStyles.statValue}>{archivedCount}</span>
              <span className={pageStyles.statHint}>chỉ xem hoặc khôi phục</span>
            </li>
            <li className={pageStyles.stat}>
              <span className={pageStyles.statLabel}>Bạn là Owner</span>
              <span className={pageStyles.statValue}>{ownerCount}</span>
              <span className={pageStyles.statHint}>quyền quản trị đầy đủ</span>
            </li>
          </ul>

          <WorkspaceSwitcher
            workspaces={workspaces as WorkspaceSwitcherItem[]}
          />

          <div className={pageStyles.split}>
            <WorkspaceList workspaces={workspaces} />

            <section
              id="tao-workspace"
              className={`account-card ${pageStyles.createPanel}`}
              aria-labelledby="create-workspace-heading"
            >
              <div className="account-card-heading">
                <div>
                  <span className="eyebrow">KHỞI TẠO</span>
                  <h2 id="create-workspace-heading">Tạo Workspace mới</h2>
                </div>

                <span className="account-status">OWNER</span>
              </div>

              {!user.email_confirmed_at ? (
                <p className="auth-notice" role="status">
                  Email của bạn chưa được xác minh.
                  Hãy xác minh email trước khi tạo Workspace.
                </p>
              ) : (
                <form className="auth-form" action={createWorkspaceAction}>
                  <input type="hidden" name="expected_user_id" value={user.id} />

                  <label className="auth-field">
                    <span>Tên Workspace</span>
                    <input
                      name="name"
                      required
                      minLength={1}
                      maxLength={100}
                      placeholder="Ví dụ: Obsidian Studio"
                    />
                  </label>

                  <label className="auth-field">
                    <span>Slug (không bắt buộc)</span>
                    <input
                      name="slug"
                      maxLength={100}
                      autoComplete="off"
                      placeholder="ban-test-dau-tien"
                    />
                    <small>
                      Có thể nhập tiếng Việt hoặc dấu cách; hệ thống sẽ tự chuẩn hóa
                      thành chữ thường không dấu và dấu gạch nối. Để trống để tạo slug
                      từ tên Workspace.
                    </small>
                  </label>

                  <label className="auth-field">
                    <span>Mô tả</span>
                    <textarea
                      name="description"
                      maxLength={500}
                      rows={3}
                      placeholder="Mục tiêu và phạm vi của Workspace này..."
                    />
                  </label>

                  <button className="button button--light" type="submit">
                    Tạo Workspace <span aria-hidden="true">↗</span><PendingMark />
                  </button>
                </form>
              )}
            </section>
          </div>
        </div>
      </main>
    </>
  );
}

export default function WorkspacesPage({ searchParams }: PageProps) {
  return (
    <Suspense
      fallback={<PrivateLoading current="workspaces" label="Đang tải Workspace..." />}
    >
      <WorkspacesPageContent searchParams={searchParams} />
    </Suspense>
  );
}
