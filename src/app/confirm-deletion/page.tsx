import { PendingMark } from "@/components/ui/pending-mark";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { hashToken } from "@/lib/account/deletion-email";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/service";

export const metadata = { title: "Xác nhận yêu cầu xóa tài khoản", robots: { index: false }, referrer: "no-referrer" };

// Chỉ POST mới đổi trạng thái; mở link (GET) không làm gì
async function confirmAction(formData: FormData) {
  "use server";
  const token = String(formData.get("token") ?? "");
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
    redirect("/confirm-deletion?status=invalid");
  }

  const db = createSupabaseServiceRoleClient();
  if (!db) redirect("/confirm-deletion?status=failed");

  type ConfirmationClaimResult = {
    data: Array<{ request_id: string; user_id: string; confirmed_at: string; claimed_at: string }> | null;
    error: { code?: string } | null;
  };
  let claimResult: ConfirmationClaimResult | null = null;
  let claimErrorCode: string | null = null;
  try {
    const result = await db.rpc("claim_account_deletion_request", {
      p_token_hash: hashToken(token),
    });
    claimResult = { data: result.data, error: result.error };
    if (result.error) claimErrorCode = result.error.code ?? "unknown";
  } catch {
    claimErrorCode = "exception";
  }

  if (claimErrorCode) {
    console.error("[account-deletion] atomic confirmation claim failed", { code: claimErrorCode });
  }

  const claimedRow = claimErrorCode ? undefined : claimResult?.data?.[0];
  let requestId = claimedRow?.request_id;
  let claimTimestamp = claimedRow?.confirmed_at;
  let claimLeaseTimestamp = claimedRow?.claimed_at;
  let claimWasRecovered = false;
  let claimedUserId = claimedRow?.user_id;
  let authDeletionCompleted = false;

  if (claimErrorCode || !requestId) {
    // A previous POST may have atomically claimed the token and deleted Auth,
    // but failed before history finalization. Recover only through the FK proof.
    let consumedClaim: { request_id: string } | null = null;
    let consumedClaimErrorCode: string | null = null;
    try {
      const { data, error } = await db
        .from("account_deletion_confirmations")
        .select("request_id")
        .eq("token_hash", hashToken(token))
        .not("confirmed_at", "is", null)
        .maybeSingle();
      if (error) consumedClaimErrorCode = error.code ?? "unknown";
      else consumedClaim = data;
    } catch {
      consumedClaimErrorCode = "exception";
    }

    if (consumedClaimErrorCode) {
      console.error("[account-deletion] consumed confirmation lookup failed", {
        code: consumedClaimErrorCode,
      });
      redirect("/confirm-deletion?status=verification-pending");
    }
    if (!consumedClaim?.request_id) {
      if (claimErrorCode) redirect("/confirm-deletion?status=verification-pending");
      redirect("/confirm-deletion?status=invalid");
    }

    requestId = consumedClaim.request_id;
    let recoveredRequest: { user_id: string | null; status: string } | null = null;
    let recoveredRequestErrorCode: string | null = null;
    try {
      const { data, error } = await db
        .from("account_deletion_requests")
        .select("user_id, status")
        .eq("id", requestId)
        .maybeSingle();
      if (error) recoveredRequestErrorCode = error.code ?? "unknown";
      else recoveredRequest = data;
    } catch {
      recoveredRequestErrorCode = "exception";
    }

    if (recoveredRequestErrorCode || !recoveredRequest) {
      console.error("[account-deletion] consumed request recovery lookup failed", {
        code: recoveredRequestErrorCode ?? "not_found",
      });
      redirect("/confirm-deletion?status=verification-pending");
    }
    if (recoveredRequest.status === "fulfilled" && recoveredRequest.user_id === null) {
      // The prior finalization committed but its response may have been lost.
      // The retained token hash is a consumed, non-actionable idempotency proof.
      authDeletionCompleted = true;
    } else if (recoveredRequest.status !== "deleting") {
      redirect("/confirm-deletion?status=invalid");
    } else if (recoveredRequest.user_id === null) {
      // Auth is already gone. Retry only the idempotent history finalization.
      authDeletionCompleted = true;
    } else {
      // A prior process may have crashed after consuming the token but before
      // deleting Auth. Retry only after its DB lease has been stale for 5 minutes.
      let retryClaim: { request_id: string; user_id: string; confirmed_at: string; claimed_at: string } | null = null;
      let retryClaimErrorCode: string | null = null;
      try {
        const { data, error } = await db.rpc("retry_account_deletion_claim", {
          p_token_hash: hashToken(token),
        });
        if (error) retryClaimErrorCode = error.code ?? "unknown";
        else retryClaim = Array.isArray(data) ? (data[0] ?? null) : null;
      } catch {
        retryClaimErrorCode = "exception";
      }

      if (retryClaimErrorCode) {
        console.error("[account-deletion] stale claim recovery failed", {
          code: retryClaimErrorCode,
        });
        redirect("/confirm-deletion?status=verification-pending");
      }
      if (!retryClaim || retryClaim.request_id !== requestId || retryClaim.user_id !== recoveredRequest.user_id) {
        redirect("/confirm-deletion?status=verification-pending");
      }
      claimTimestamp = retryClaim.confirmed_at;
      claimLeaseTimestamp = retryClaim.claimed_at;
      claimWasRecovered = true;
      claimedUserId = retryClaim.user_id;
      authDeletionCompleted = false;
    }
  }

  if (!requestId) redirect("/confirm-deletion?status=invalid");

  if (!authDeletionCompleted) {
    if (!claimTimestamp || !claimLeaseTimestamp || !claimedUserId) {
      redirect("/confirm-deletion?status=verification-pending");
    }

    // The DB release RPC checks the exact timestamp created by this claim and
    // the FK-backed user reference. It cannot release a newer or completed claim.
    const releaseConfirmationClaim = async (): Promise<boolean> => {
      try {
        const { data, error } = await db.rpc("release_account_deletion_claim", {
          p_request_id: requestId,
          p_confirmed_at: claimTimestamp,
          p_claimed_at: claimLeaseTimestamp,
        });
        if (error || data !== true) {
          console.error("[account-deletion] confirmation claim release failed", {
            code: error?.code ?? "claim_not_released",
          });
          return false;
        }
        return true;
      } catch {
        console.error("[account-deletion] confirmation claim release threw");
        return false;
      }
    };

    let request: { user_id: string | null; status: string } | null = null;
    let requestReadErrorCode: string | null = null;
    try {
      const { data, error } = await db
        .from("account_deletion_requests")
        .select("user_id, status")
        .eq("id", requestId)
        .maybeSingle();
      if (error) requestReadErrorCode = error.code ?? "unknown";
      else request = data;
    } catch {
      requestReadErrorCode = "exception";
    }

    if (requestReadErrorCode || !request) {
      if (requestReadErrorCode) {
        console.error("[account-deletion] request lookup failed", { code: requestReadErrorCode });
      }
      if (claimWasRecovered) redirect("/confirm-deletion?status=verification-pending");
      const released = await releaseConfirmationClaim();
      if (!released) redirect("/confirm-deletion?status=verification-pending");
      redirect("/confirm-deletion?status=failed");
    }

    if (request.status === "fulfilled" && request.user_id === null) {
      // Another retry may have completed both Auth deletion and finalization
      // while this POST was waiting. Treat the confirmed terminal state as success.
      authDeletionCompleted = true;
    } else if (request.status !== "deleting") {
      if (claimWasRecovered) redirect("/confirm-deletion?status=verification-pending");
      const released = await releaseConfirmationClaim();
      if (!released) redirect("/confirm-deletion?status=verification-pending");
      redirect("/confirm-deletion?status=failed");
    }

    // If the FK is already detached, Auth deletion committed in an earlier POST.
    if (request.status === "deleting") authDeletionCompleted = request.user_id === null;

    if (!authDeletionCompleted && request.user_id && request.user_id !== claimedUserId) {
      redirect("/confirm-deletion?status=verification-pending");
    }

    if (!authDeletionCompleted && request.user_id) {
      let authDeleteErrorCode: string | null = null;
      let authDeleteThrew = false;
      let heartbeatActive = true;
      let heartbeatFailed = false;
      let cancelHeartbeatWait = () => {};
      let currentClaimLeaseTimestamp: string = claimLeaseTimestamp;
      const heartbeatPromise = (async () => {
        while (heartbeatActive) {
          await new Promise<void>((resolve) => {
            const timer = setTimeout(resolve, 30_000);
            cancelHeartbeatWait = () => {
              clearTimeout(timer);
              resolve();
            };
          });
          cancelHeartbeatWait = () => {};
          if (!heartbeatActive) break;
          try {
            const { data, error } = await db.rpc("renew_account_deletion_claim", {
              p_request_id: requestId,
              p_confirmed_at: claimTimestamp,
              p_claimed_at: currentClaimLeaseTimestamp,
            });
            if (error || typeof data !== "string" || !data) {
              heartbeatFailed = true;
              console.error("[account-deletion] claim heartbeat failed", {
                code: error?.code ?? "lease_not_renewed",
              });
              break;
            }
            currentClaimLeaseTimestamp = data;
            claimLeaseTimestamp = data;
          } catch {
            heartbeatFailed = true;
            console.error("[account-deletion] claim heartbeat threw");
            break;
          }
        }
      })();

      try {
        const { error } = await db.auth.admin.deleteUser(request.user_id);
        if (error) authDeleteErrorCode = error.code ?? "unknown";
      } catch {
        authDeleteThrew = true;
      } finally {
        heartbeatActive = false;
        cancelHeartbeatWait();
        await heartbeatPromise;
      }

      if (authDeleteErrorCode || authDeleteThrew) {
        if (authDeleteErrorCode) {
          console.error("[account-deletion] Auth deletion returned an error", {
            code: authDeleteErrorCode,
          });
        } else {
          console.error("[account-deletion] Auth deletion outcome requires verification");
        }

        // Auth may commit before its response fails. ON DELETE SET NULL is the
        // durable source of truth; keep the claim locked and permit a same-link
        // retry only after the database lease expires.
        let verifiedUserId: string | null | undefined;
        let verificationErrorCode: string | null = null;
        try {
          const { data, error } = await db
            .from("account_deletion_requests")
            .select("user_id")
            .eq("id", requestId)
            .maybeSingle();
          if (error) verificationErrorCode = error.code ?? "unknown";
          else if (!data) verificationErrorCode = "request_not_found";
          else verifiedUserId = data.user_id;
        } catch {
          verificationErrorCode = "exception";
        }

        if (verificationErrorCode) {
          console.error("[account-deletion] Auth deletion outcome could not be verified", {
            code: verificationErrorCode,
          });
          redirect("/confirm-deletion?status=verification-pending");
        }

        if (verifiedUserId === null) {
          authDeletionCompleted = true;
        } else if (verifiedUserId === request.user_id) {
          if (authDeleteThrew || heartbeatFailed) {
            redirect("/confirm-deletion?status=verification-pending");
          }
          const released = await releaseConfirmationClaim();
          if (!released) redirect("/confirm-deletion?status=verification-pending");
          redirect("/confirm-deletion?status=failed");
        } else {
          redirect("/confirm-deletion?status=verification-pending");
        }
      } else {
        // A successful Auth response is not enough to report deletion success:
        // verify the database FK has detached the Auth user before finalization.
        let detachedUserVerified = false;
        let postDeleteVerificationErrorCode: string | null = null;
        for (let verifyAttempt = 1; verifyAttempt <= 2 && !detachedUserVerified; verifyAttempt += 1) {
          try {
            const { data, error } = await db
              .from("account_deletion_requests")
              .select("user_id, status")
              .eq("id", requestId)
              .maybeSingle();
            if (error) {
              postDeleteVerificationErrorCode = error.code ?? "unknown";
            } else if (!data) {
              postDeleteVerificationErrorCode = "request_not_found";
            } else if (data.user_id === null && data.status === "deleting") {
              detachedUserVerified = true;
              postDeleteVerificationErrorCode = null;
            } else {
              postDeleteVerificationErrorCode = "auth_user_still_linked";
            }
          } catch {
            postDeleteVerificationErrorCode = "exception";
          }
          if (!detachedUserVerified && verifyAttempt < 2) {
            await new Promise((resolve) => setTimeout(resolve, 150));
          }
        }
        if (!detachedUserVerified) {
          console.error("[account-deletion] successful Auth response is not yet confirmed by the request FK", {
            code: postDeleteVerificationErrorCode ?? "unknown",
          });
          redirect("/confirm-deletion?status=verification-pending");
        }
        authDeletionCompleted = true;
      }
    }
  }

  if (!authDeletionCompleted) redirect("/confirm-deletion?status=verification-pending");

  // Auth deletion is outside PostgreSQL's transaction. The server-only RPC
  // finalizes retained history and is idempotent, so retry a lost/failed reply.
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
  if (status === "verification-pending") return <p>Yêu cầu xóa đang được đối chiếu. Để tránh hai tiến trình chạy đồng thời, hãy mở lại chính liên kết trong email sau ít nhất 5 phút để tiếp tục; không cần gửi yêu cầu email mới.</p>;
  if (status === "failed") return <p>Chưa xóa được tài khoản. Tài khoản có thể đang thuộc một Workspace hoặc là quản trị viên.</p>;
  if (status || !token) return <p>Liên kết không hợp lệ, đã hết hạn hoặc đã được dùng. Hãy gửi lại email từ trang yêu cầu.</p>;
  return (
    <form className="auth-form" action={confirmAction}>
      <input type="hidden" name="token" value={token} />
      <button className="button button--light" type="submit">Xóa vĩnh viễn tài khoản của tôi<PendingMark /></button>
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
