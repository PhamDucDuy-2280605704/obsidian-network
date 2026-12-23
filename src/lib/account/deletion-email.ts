import "server-only";
import { createHash, randomBytes } from "node:crypto";
import nodemailer from "nodemailer";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/service";

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

const escapeHtml = (v: string) => v.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export async function sendDeletionConfirmation(input: { requestId: string; email: string; name: string }) {
  const db = createSupabaseServiceRoleClient();
  const host = process.env.OBSIDIAN_AUTH_SMTP_HOST;
  const user = process.env.OBSIDIAN_AUTH_SMTP_USER;
  const pass = process.env.OBSIDIAN_AUTH_SMTP_PASS;
  const from = process.env.OBSIDIAN_AUTH_SMTP_FROM;
  if (!db || !host || !user || !pass || !from) return "mail-error";

  const table = () => db.from("account_deletion_confirmations");
  const created = await table().upsert({ request_id: input.requestId }, { onConflict: "request_id", ignoreDuplicates: true });
  if (created.error) return "mail-error";

  // Giữ chỗ nguyên tử: mỗi 2 phút tối đa một lần gửi, chống bấm đúp
  const token = randomBytes(32).toString("base64url");
  const now = Date.now();
  const claim = await table()
    .update({ token_hash: hashToken(token), expires_at: new Date(now + 30 * 60_000).toISOString(), attempted_at: new Date(now).toISOString() })
    .eq("request_id", input.requestId)
    .is("confirmed_at", null)
    .or(`attempted_at.is.null,attempted_at.lt.${new Date(now - 120_000).toISOString()}`)
    .select("request_id");
  if (claim.error) return "mail-error";
  if (!claim.data.length) return "cooldown";

  const url = new URL("/confirm-deletion", process.env.WORKSPACE_APP_URL ?? "http://localhost:3000");
  url.searchParams.set("token", token);
  const intro = `Xin chào ${input.name}, chúng tôi nhận được yêu cầu xóa tài khoản ${input.email}.`;
  const note = "Khi bạn xác nhận, tài khoản bị xóa vĩnh viễn và không khôi phục được. Liên kết có hiệu lực 30 phút và dùng một lần. Nếu không phải bạn, hãy bỏ qua email; tài khoản sẽ không bị xóa.";
  try {
    await nodemailer
      .createTransport({ host, port: 465, secure: true, auth: { user, pass } })
      .sendMail({
        from: { name: process.env.OBSIDIAN_AUTH_SMTP_SENDER_NAME ?? "OBSIDIAN NETWORK", address: from },
        to: input.email,
        subject: "[OBSIDIAN NETWORK] Xác nhận yêu cầu xóa tài khoản",
        text: `${intro}\n\nXác nhận: ${url}\n\n${note}`,
        html: `<h2>OBSIDIAN NETWORK</h2><p>${escapeHtml(intro)}</p><p><a href="${url}" style="display:inline-block;padding:12px 18px;background:#8b5cf6;color:#fff">XÁC NHẬN YÊU CẦU</a></p><p>${note}</p>`,
      });
  } catch {
    return "mail-error";
  }
  await table().update({ sent_at: new Date().toISOString() }).eq("request_id", input.requestId);
  return "sent";
}
