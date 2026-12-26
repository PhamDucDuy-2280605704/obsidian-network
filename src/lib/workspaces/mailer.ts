import "server-only";

import { randomUUID } from "node:crypto";
import { createConnection } from "node:net";
import { createInterface } from "node:readline";
import nodemailer from "nodemailer";

function encodeBase64Lines(value: string): string {
  const encoded = Buffer.from(value, "utf8").toString("base64");
  return encoded.match(/.{1,76}/g)?.join("\r\n") ?? "";
}

function normalizeSmtpResponse(lines: string[]): number {
  const last = lines.at(-1) ?? "";
  return Number(last.slice(0, 3));
}

async function sendLocalSmtp(input: {
  to: string;
  subject: string;
  text: string;
  html: string;
}) {
  const host = (process.env.WORKSPACE_SMTP_HOST ?? "localhost").trim();
  const port = Number(process.env.WORKSPACE_SMTP_PORT ?? "54325");
  const from = (process.env.WORKSPACE_SMTP_FROM_EMAIL ?? "no-reply@obsidian.local").trim();
  const fromName = process.env.WORKSPACE_SMTP_FROM_NAME ?? "OBSIDIAN NETWORK";

  if (process.env.NODE_ENV === "production" || !["localhost", "::1"].includes(host)) {
    throw new Error("provider_unavailable");
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(from)) {
    throw new Error("provider_unavailable");
  }

  const socket = createConnection({ host, port });
  socket.setTimeout(12_000, () => socket.destroy(new Error("SMTP timeout")));
  const reader = createInterface({ input: socket, crlfDelay: Infinity });
  const iterator = reader[Symbol.asyncIterator]();

  async function readReply(expected: number): Promise<void> {
    const lines: string[] = [];
    while (true) {
      const next = await iterator.next();
      if (next.done) throw new Error("SMTP connection closed");
      const line = next.value;
      lines.push(line);
      const code = line.slice(0, 3);
      if (line.length < 4 || line[3] !== "-") break;
      if (!/^\d{3}$/.test(code)) throw new Error("SMTP invalid response");
    }
    if (normalizeSmtpResponse(lines) !== expected) throw new Error("SMTP rejected command");
  }

  function command(value: string) {
    socket.write(`${value}\r\n`);
  }

  try {
    await new Promise<void>((resolve, reject) => {
      socket.once("connect", resolve);
      socket.once("error", reject);
    });
    await readReply(220);
    command("EHLO obsidian-network.local");
    await readReply(250);
    command(`MAIL FROM:<${from}>`);
    await readReply(250);
    command(`RCPT TO:<${input.to}>`);
    await readReply(250);
    command("DATA");
    await readReply(354);

    const boundary = `obsidian-${randomUUID()}`;
    const subject = `=?UTF-8?B?${Buffer.from(input.subject, "utf8").toString("base64")}?=`;
    const html = encodeBase64Lines(input.html);
    const text = encodeBase64Lines(input.text);
    const safeFromName = fromName.replace(/[\r\n\"]/g, "");
    const message = [
      `From: "${safeFromName}" <${from}>`,
      `To: <${input.to}>`,
      `Subject: ${subject}`,
      `Date: ${new Date().toUTCString()}`,
      `Message-ID: <${randomUUID()}@obsidian.local>`,
      "MIME-Version: 1.0",
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      "",
      `--${boundary}`,
      'Content-Type: text/plain; charset="UTF-8"',
      "Content-Transfer-Encoding: base64",
      "",
      text,
      `--${boundary}`,
      'Content-Type: text/html; charset="UTF-8"',
      "Content-Transfer-Encoding: base64",
      "",
      html,
      `--${boundary}--`,
      "",
    ].join("\r\n").replace(/(^|\r\n)\./g, "$1..");

    socket.write(`${message}\r\n.\r\n`);
    await readReply(250);
    command("QUIT");
    await readReply(221);
  } finally {
    reader.close();
    socket.end();
  }
}

function normalizeConfiguredSmtpError(error: unknown): Error {
  if (error instanceof Error && ["rate_limited", "invalid_recipient", "provider_unavailable"].includes(error.message)) {
    return error;
  }

  const details = typeof error === "object" && error !== null
    ? error as { code?: unknown; responseCode?: unknown; response?: unknown }
    : {};
  const responseCode = typeof details.responseCode === "number" ? details.responseCode : Number(details.responseCode);
  const response = typeof details.response === "string" ? details.response.toLowerCase() : "";

  if (/rate.?limit|too many|throttl/.test(response)) return new Error("rate_limited");
  if (details.code === "EENVELOPE" || ([550, 551, 553].includes(responseCode) && /recipient|mailbox|address/.test(response))) {
    return new Error("invalid_recipient");
  }
  return new Error("provider_unavailable");
}

/** Uses the same server-only SMTP account already used by account deletion mail. */
function acceptedRecipientAddress(recipient: unknown): string | null {
  if (typeof recipient === "string") return recipient;
  if (recipient === null || typeof recipient !== "object" || !("address" in recipient)) return null;
  const address = recipient.address;
  return typeof address === "string" ? address : null;
}

async function sendConfiguredSmtp(input: {
  to: string;
  subject: string;
  text: string;
  html: string;
  invitationId: string;
}) {
  const host = process.env.OBSIDIAN_AUTH_SMTP_HOST?.trim();
  const user = process.env.OBSIDIAN_AUTH_SMTP_USER?.trim();
  const pass = process.env.OBSIDIAN_AUTH_SMTP_PASS;
  const from = process.env.OBSIDIAN_AUTH_SMTP_FROM?.trim();
  const senderName = process.env.OBSIDIAN_AUTH_SMTP_SENDER_NAME?.trim() || "OBSIDIAN NETWORK";

  if (!host || !user || !pass || !from || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(from)) {
    throw new Error("provider_unavailable");
  }

  const transport = nodemailer.createTransport({
    host,
    port: 465,
    secure: true,
    auth: { user, pass },
    connectionTimeout: 12_000,
    greetingTimeout: 12_000,
    socketTimeout: 12_000,
  });

  try {
    const result = await transport.sendMail({
      from: { name: senderName, address: from },
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
      headers: { "X-Obsidian-Invitation-ID": input.invitationId },
    });
    const acceptedRecipients: unknown[] = result.accepted ?? [];
    const accepted = acceptedRecipients.some((recipient) => {
      const address = acceptedRecipientAddress(recipient);
      return address !== null && address.toLowerCase() === input.to.toLowerCase();
    });
    if (!accepted) throw new Error("invalid_recipient");
  } catch (error) {
    throw normalizeConfiguredSmtpError(error);
  } finally {
    transport.close();
  }
}

async function sendResend(input: {
  to: string;
  subject: string;
  text: string;
  html: string;
  idempotencyKey: string;
}) {
  const key = process.env.RESEND_API_KEY?.trim();
  const from = process.env.WORKSPACE_INVITATION_FROM_EMAIL?.trim();
  if (!key || !from) throw new Error("provider_unavailable");

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "Idempotency-Key": input.idempotencyKey,
    },
    body: JSON.stringify({ from, to: [input.to], subject: input.subject, text: input.text, html: input.html }),
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
  });

  if (response.status === 429) throw new Error("rate_limited");
  if (response.status === 400 || response.status === 422) throw new Error("invalid_recipient");
  if (!response.ok) throw new Error("provider_unavailable");
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "\'": "&#39;" })[character] ?? character);
}

export async function sendWorkspaceInvitationEmail(input: {
  to: string;
  workspaceName: string;
  inviterEmail: string;
  acceptUrl: string;
  invitationId: string;
}) {
  const subject = `Lời mời tham gia Workspace ${input.workspaceName}`;
  const text = [
    `Bạn được ${input.inviterEmail} mời tham gia Workspace "${input.workspaceName}" trên OBSIDIAN NETWORK.`,
    "",
    `Chấp nhận lời mời: ${input.acceptUrl}`,
    "",
    "Liên kết hết hạn sau 7 ngày và chỉ người dùng đã xác minh đúng email nhận lời mời mới có thể chấp nhận.",
    "Nếu bạn không mong đợi lời mời này, hãy bỏ qua email.",
  ].join("\n");
  const safeName = escapeHtml(input.workspaceName);
  const safeInviter = escapeHtml(input.inviterEmail);
  const safeUrl = escapeHtml(input.acceptUrl);
  const html = `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#17191d"><h2>OBSIDIAN NETWORK</h2><p>${safeInviter} đã mời bạn tham gia Workspace <strong>${safeName}</strong>.</p><p><a href="${safeUrl}" style="display:inline-block;padding:12px 18px;background:#8b5cf6;color:#fff;text-decoration:none">Chấp nhận lời mời</a></p><p>Liên kết hết hạn sau 7 ngày. Bạn cần đăng nhập bằng email đã xác minh khớp với địa chỉ nhận lời mời.</p><p>Nếu bạn không mong đợi lời mời này, hãy bỏ qua email.</p></div>`;

  const provider = (process.env.WORKSPACE_EMAIL_PROVIDER ?? (process.env.NODE_ENV === "production" ? "smtp" : "local-smtp")).trim().toLowerCase();
  if (provider === "local-smtp") return sendLocalSmtp({ to: input.to, subject, text, html });
  if (provider === "smtp") return sendConfiguredSmtp({
    to: input.to,
    subject,
    text,
    html,
    invitationId: input.invitationId,
  });
  if (provider === "resend") return sendResend({
    to: input.to,
    subject,
    text,
    html,
    idempotencyKey: `workspace-invitation/${input.invitationId}`,
  });
  throw new Error("provider_unavailable");
}

export function invitationDeliveryErrorCode(error: unknown): "provider_unavailable" | "rate_limited" | "invalid_recipient" | "unknown" {
  const message = error instanceof Error ? error.message : "";
  if (message === "rate_limited") return "rate_limited";
  if (message === "invalid_recipient") return "invalid_recipient";
  if (message === "provider_unavailable") return "provider_unavailable";
  return "unknown";
}
