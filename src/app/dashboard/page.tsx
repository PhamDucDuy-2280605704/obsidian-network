import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { SupabaseSetupNotice } from "@/components/auth/supabase-setup-notice";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = {
  title: "Tổng quan",
  robots: { index: false, follow: false },
};

export default async function DashboardPage() {
  await connection();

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
    redirect("/login?next=%2Fdashboard");
  }

  // Bốn truy vấn dưới đây độc lập với nhau nên chạy song song (một lượt chờ thay vì bốn lượt nối tiếp).
  const [
    { data: profile, error: profileError },
    { data: unreadNotificationData, error: unreadNotificationError },
    { data: systemUnreadNotificationData, error: systemUnreadNotificationError },
    { data: workspaceRows, error: workspaceError },
    { data: membershipRows, error: membershipError },
    { data: taskRows, error: taskError },
  ] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle(),
    supabase.rpc("count_my_unread_notifications"),
    supabase.rpc("count_my_unread_system_notifications"),
    supabase.from("workspaces").select("id,name,slug,status").order("created_at", { ascending: false }),
    supabase.from("workspace_members").select("workspace_id,role").eq("user_id", user.id),
    // Việc được giao cho chính người dùng; RLS vẫn giới hạn theo Workspace.
    supabase.from("workspace_tasks").select("id,title,status,due_date,workspace_id,project_id")
      .eq("assignee_user_id", user.id).neq("status", "done").is("archived_at", null)
      .order("due_date", { ascending: true, nullsFirst: false }).limit(20),
  ]);

  const profileState = profileError ? "error" : profile ? "ready" : "missing";
  const unreadNotificationCount = unreadNotificationError || typeof unreadNotificationData !== "number"
    ? null
    : unreadNotificationData;
  const systemUnreadNotificationCount = systemUnreadNotificationError || typeof systemUnreadNotificationData !== "number"
    ? null
    : systemUnreadNotificationData;
  const roleByWorkspace = new Map((membershipRows ?? []).map((membership) => [membership.workspace_id, membership.role]));
  const workspaces = (workspaceRows ?? []).flatMap((workspace) => {
    const role = roleByWorkspace.get(workspace.id);
    if (role !== "owner" && role !== "member" && role !== "viewer") return [];
    return [{
      id: workspace.id,
      name: workspace.name,
      slug: workspace.slug,
      status: workspace.status as "active" | "archived",
      role,
    }];
  });

  return (
    <DashboardShell
      userId={user.id}
      showGuide={user.user_metadata?.guide_seen !== true}
      displayName={profile?.display_name ?? null}
      email={user.email ?? null}
      emailConfirmed={Boolean(user.email_confirmed_at)}
      profileState={profileState}
      workspaces={workspaces}
      tasks={taskError ? null : (taskRows ?? []).filter((task) => workspaces.some((w) => w.id === task.workspace_id && w.status === "active"))}
      unreadNotificationCount={unreadNotificationCount}
      systemUnreadNotificationCount={systemUnreadNotificationCount}
      workspaceLoadError={Boolean(workspaceError || membershipError)}
    />
  );
}