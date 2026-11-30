
import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import Link from "next/link";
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
    text: "Không thể tạo Workspace. Kiểm tra migration Module 4 và quyền truy cập Supabase Local.",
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
      <main className="account-page">
        <div className="container account-card">
          <SupabaseSetupNotice />
        </div>
      </main>
    );
  }

  const supabase = await createSupabaseServerClient();

  if (!supabase) {
    return (
      <main className="account-page">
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

  const { data: rows, error } = await supabase
    .from("workspaces")
    .select("id,name,slug,description,status,created_at")
    .order("created_at", { ascending: false });

  const { data: membershipRows, error: membershipError } = await supabase
    .from("workspace_members")
    .select("workspace_id,role")
    .eq("user_id", user.id);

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

  return (
    <main className="account-page">
      <div
        className="container account-container"
        style={{ maxWidth: 1080 }}
      >
        <header className="account-heading">
          <span className="eyebrow">
            OBSIDIAN NETWORK / WORKSPACE
          </span>

          <h1>Không gian làm việc.</h1>

          <p>
            Quản lý các Workspace mà bạn sở hữu hoặc tham gia.
            Mỗi Workspace có một Owner duy nhất và hai vai trò
            thành viên là Member, Viewer.
          </p>

          <p style={{ marginTop: 10 }}>
            <Link
              href="/dashboard"
              className="account-back-link"
            >
              ← Tổng quan tài khoản
            </Link>
          </p>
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
          <p
            className="auth-feedback auth-feedback--error"
            role="alert"
          >
            Không thể tải đầy đủ Workspace và membership.
            Hãy kiểm tra migration, grants và RLS trên Supabase Local.
          </p>
        )}

        <WorkspaceSwitcher
          workspaces={workspaces as WorkspaceSwitcherItem[]}
        />

        <section
          id="tao-workspace"
          className="account-card"
          aria-labelledby="create-workspace-heading"
        >
          <div className="account-card-heading">
            <div>
              <span className="eyebrow">KHỞI TẠO</span>
              <h2 id="create-workspace-heading">
                Tạo Workspace mới
              </h2>
            </div>

            <span className="account-status">OWNER</span>
          </div>

          {!user.email_confirmed_at ? (
            <p className="auth-notice" role="status">
              Email của bạn chưa được xác minh.
              Hãy xác minh email trước khi tạo Workspace.
            </p>
          ) : (
            <form
              className="auth-form"
              action={createWorkspaceAction}
            >
              <input
                type="hidden"
                name="expected_user_id"
                value={user.id}
              />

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

              <button
                className="button button--light"
                type="submit"
              >
                Tạo Workspace{" "}
                <span aria-hidden="true">↗</span>
              </button>
            </form>
          )}
        </section>

        <WorkspaceList workspaces={workspaces} />
      </div>
    </main>
  );
}

export default function WorkspacesPage({ searchParams }: PageProps) {
  return (
    <Suspense
      fallback={
        <main className="account-page">
          <div
            className="container account-card"
            role="status"
          >
            Đang tải Workspace...
          </div>
        </main>
      }
    >
      <WorkspacesPageContent searchParams={searchParams} />
    </Suspense>
  );
}
