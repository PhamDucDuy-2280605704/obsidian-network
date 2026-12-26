import { Suspense } from "react";
import { redirect } from "next/navigation";
import { hashToken } from "@/lib/account/deletion-email";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/service";

export const metadata = { title: "Xác nhận yêu cầu xóa tài khoản", robots: { index: false }, referrer: "no-referrer" };

// Chỉ POST mới đổi trạng thái; mở link (GET) không làm gì
async function confirmAction(formData: FormData) {
  "use server";
  const db = createSupabaseServiceRoleClient();
  const now = new Date().toISOString();
  const result = await db
    ?.from("account_deletion_confirmations")
    .update({ confirmed_at: now })
    .eq("token_hash", hashToken(String(formData.get("token") ?? "")))
    .is("confirmed_at", null)
    .gt("expires_at", now)
    .select("request_id");
  const requestId = result?.data?.[0]?.request_id;
  if (!db || !requestId) redirect("/confirm-deletion?status=invalid");

  const { data: request } = await db.from("account_deletion_requests").select("user_id").eq("id", requestId).single();
  if (!request?.user_id) redirect("/confirm-deletion?status=failed");

  // Xóa thật, không khôi phục được. Database chặn nếu là Admin hoặc còn thuộc Workspace
  const { error } = await db.auth.admin.deleteUser(request.user_id);
  if (error) {
    await db.from("account_deletion_confirmations").update({ confirmed_at: null }).eq("request_id", requestId);
    redirect("/confirm-deletion?status=failed");
  }

  // Auth deletion is already complete. Finalize the retained request separately;
  // never report that the account deletion failed if this bookkeeping step is unavailable.
  let finalized = false;
  for (let attempt = 1; attempt <= 2 && !finalized; attempt += 1) {
    try {
      const { data: finalizationResult, error: finalizationError } = await db.rpc(
        "complete_account_deletion_request",
        { p_request_id: requestId },
      );
      finalized = !finalizationError && finalizationResult === true;
      if (finalizationError) {
        console.error("[account-deletion] finalization failed", {
          attempt,
          code: finalizationError.code ?? "unknown",
        });
      }
    } catch {
      console.error("[account-deletion] finalization request threw", { attempt });
    }
  }

  if (!finalized) redirect("/confirm-deletion?status=ok-untracked");
  redirect("/confirm-deletion?status=ok");
}

async function Content({ searchParams }: { searchParams: Promise<{ token?: string; status?: string }> }) {
  const { token, status } = await searchParams;
  if (status === "ok") return <p>Tài khoản đã được xóa.</p>;
  if (status === "ok-untracked") return <p>Tài khoản đã được xóa, nhưng lịch sử yêu cầu chưa đồng bộ được. Vui lòng liên hệ quản trị viên để đối chiếu trạng thái.</p>;
  if (status === "failed") return <p>Chưa xóa được tài khoản. Tài khoản có thể đang thuộc một Workspace hoặc là quản trị viên.</p>;
  if (status || !token) return <p>Liên kết không hợp lệ, đã hết hạn hoặc đã được dùng. Hãy gửi lại email từ trang yêu cầu.</p>;
  return (
    <form className="auth-form" action={confirmAction}>
      <input type="hidden" name="token" value={token} />
      <button className="button button--light" type="submit">Xóa vĩnh viễn tài khoản của tôi</button>
    </form>
  );
}

export default function Page({ searchParams }: { searchParams: Promise<{ token?: string; status?: string }> }) {
  return (
    <main tabIndex={-1} id="main-content" className="account-page">
      <div className="container account-card">
        <h1>Xác nhận yêu cầu</h1>
        <Suspense fallback={<p>Đang tải...</p>}><Content searchParams={searchParams} /></Suspense>
      </div>
    </main>
  );
}
