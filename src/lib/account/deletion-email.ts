import "server-only";
import { createHash, randomBytes } from "node:crypto";
import nodemailer from "nodemailer";
import { buildAccountDeletionConfirmationUrl } from "@/lib/account/confirmation-url";
import { escapeEmailHtml } from "@/lib/email/html";
import { hasAcceptedSmtpRecipient } from "@/lib/account/smtp-accepted-recipient";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/service";

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");



export async function sendDeletionConfirmation(input: { requestId: string; email: string; name: string }) {
  const db = createSupabaseServiceRoleClient();
  const host = process.env.OBSIDIAN_AUTH_SMTP_HOST;
  const user = process.env.OBSIDIAN_AUTH_SMTP_USER;
  const pass = process.env.OBSIDIAN_AUTH_SMTP_PASS;
  const from = process.env.OBSIDIAN_AUTH_SMTP_FROM;
  if (!db || !host || !user || !pass || !from) return "mail-error";

  // Validate the public application URL before creating/changing any DB row.
  const token = randomBytes(32).toString("base64url");
  const confirmationUrl = buildAccountDeletionConfirmationUrl(
    token,
    process.env.WORKSPACE_APP_URL,
    process.env.NODE_ENV,
  );
  if (!confirmationUrl) return "mail-error";

  const table = () => db.from("account_deletion_confirmations");
  let created: { error: { code?: string } | null };
  try {
    created = await table().upsert({ request_id: input.requestId }, { onConflict: "request_id", ignoreDuplicates: true });
  } catch {
    return "mail-error";
  }
  if (created.error) return "mail-error";

  // Giữ chỗ nguyên tử: mỗi 2 phút tối đa một lần gửi, chống bấm đúp
  const now = Date.now();
  let claim: { data: Array<{ request_id: string }> | null; error: { code?: string } | null };
  try {
    claim = await table()
      .update({ token_hash: hashToken(token), expires_at: new Date(now + 30 * 60_000).toISOString(), attempted_at: new Date(now).toISOString() })
      .eq("request_id", input.requestId)
      .is("confirmed_at", null)
      .or(`attempted_at.is.null,attempted_at.lt.${new Date(now - 120_000).toISOString()}`)
      .select("request_id");
  } catch {
    return "mail-error";
  }
  if (claim.error || !Array.isArray(claim.data)) return "mail-error";
  if (claim.data.length === 0) return "cooldown";

  const intro = `Xin chào ${input.name}, chúng tôi nhận được yêu cầu xóa tài khoản ${input.email}.`;
  const note = "Khi bạn xác nhận, tài khoản bị xóa vĩnh viễn và không khôi phục được. Liên kết có hiệu lực 30 phút và dùng một lần. Nếu không phải bạn, hãy bỏ qua email; tài khoản sẽ không bị xóa.";
  let transport: ReturnType<typeof nodemailer.createTransport> | null = null;
  let recipientAccepted = false;
  try {
    transport = nodemailer.createTransport({
      host,
      port: 465,
      secure: true,
      auth: { user, pass },
      connectionTimeout: 12_000,
      greetingTimeout: 12_000,
      socketTimeout: 12_000,
    });
    const result = await transport.sendMail({
        from: { name: process.env.OBSIDIAN_AUTH_SMTP_SENDER_NAME ?? "OBSIDIAN NETWORK", address: from },
        to: input.email,
        subject: "[OBSIDIAN NETWORK] Xác nhận yêu cầu xóa tài khoản",
        text: `${intro}\n\nXác nhận: ${confirmationUrl}\n\n${note}`,
        html: `<h2>OBSIDIAN NETWORK</h2><p>${escapeEmailHtml(intro)}</p><p><a href="${escapeEmailHtml(confirmationUrl)}" style="display:inline-block;padding:12px 18px;background:#8b5cf6;color:#fff">XÁC NHẬN YÊU CẦU</a></p><p>${note}</p>`,
      });
    recipientAccepted = hasAcceptedSmtpRecipient(result.accepted, input.email);
  } catch {
    return "mail-error";
  } finally {
    try { transport?.close(); } catch { /* Best-effort transport cleanup. */ }
  }
  if (!recipientAccepted) return "mail-error";
  try {
    const { data: sentRecord, error: sentRecordError } = await table()
      .update({ sent_at: new Date().toISOString() })
      .eq("request_id", input.requestId)
      .select("request_id")
      .maybeSingle();
    if (sentRecordError || sentRecord?.request_id !== input.requestId) return "sent-untracked";
  } catch {
    return "sent-untracked";
  }
  return "sent";
}
