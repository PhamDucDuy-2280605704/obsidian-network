// Do not run the interactive SMTP CLI when Node.js test discovery loads this test-*.mjs file.
if (process.env.NODE_TEST_CONTEXT && process.env.NODE_TEST_CONTEXT.startsWith('child')) {
  process.exit(0);
}

import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

const SMTP_PORT = 465;
const TIMEOUT_MS = 12_000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function usage() {
  stdout.write(`\nOBSIDIAN NETWORK - Workspace Invitation SMTP test\n\n`);
  stdout.write(`Verify only (does not send an email):\n`);
  stdout.write(`  node --env-file=.env.local scripts/test-workspace-invitation-smtp.mjs --verify\n\n`);
  stdout.write(`Send one diagnostic email to an address you control:\n`);
  stdout.write(`  node --env-file=.env.local scripts/test-workspace-invitation-smtp.mjs --send --to you@example.com\n\n`);
}

function readArguments(argv) {
  const args = { mode: null, to: null, help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === "--verify") args.mode = "verify";
    else if (value === "--send") args.mode = "send";
    else if (value === "--to") {
      args.to = argv[index + 1] ?? null;
      index += 1;
    } else if (value === "--help" || value === "-h") args.help = true;
    else throw new Error("INVALID_ARGUMENTS");
  }
  if (args.mode === "verify" && args.to) throw new Error("INVALID_ARGUMENTS");
  if (args.mode === "send" && (!args.to || !EMAIL_PATTERN.test(args.to))) {
    throw new Error("INVALID_RECIPIENT");
  }
  if (!args.mode && !args.help) throw new Error("INVALID_ARGUMENTS");
  return args;
}

function getSmtpConfig() {
  const host = process.env.OBSIDIAN_AUTH_SMTP_HOST?.trim();
  const user = process.env.OBSIDIAN_AUTH_SMTP_USER?.trim();
  const pass = process.env.OBSIDIAN_AUTH_SMTP_PASS;
  const from = process.env.OBSIDIAN_AUTH_SMTP_FROM?.trim();
  const senderName = process.env.OBSIDIAN_AUTH_SMTP_SENDER_NAME?.trim() || "OBSIDIAN NETWORK";

  const missing = [];
  if (!host) missing.push("OBSIDIAN_AUTH_SMTP_HOST");
  if (!user) missing.push("OBSIDIAN_AUTH_SMTP_USER");
  if (!pass) missing.push("OBSIDIAN_AUTH_SMTP_PASS");
  if (!from) missing.push("OBSIDIAN_AUTH_SMTP_FROM");
  if (from && !EMAIL_PATTERN.test(from)) throw new Error("INVALID_SENDER_ADDRESS");
  if (missing.length) throw new Error(`MISSING_CONFIG:${missing.join(",")}`);

  return { host, user, pass, from, senderName };
}

function safeErrorCode(error) {
  if (error && typeof error === "object" && typeof error.code === "string" && /^[A-Z0-9_]{2,32}$/.test(error.code)) {
    return error.code;
  }
  return "SMTP_ERROR";
}

function safeResponseCode(error) {
  const value = error && typeof error === "object" ? error.responseCode : null;
  return Number.isInteger(value) && value >= 100 && value <= 599 ? value : null;
}

async function confirmRecipient(address) {
  if (!stdin.isTTY || !stdout.isTTY) throw new Error("INTERACTIVE_CONFIRMATION_REQUIRED");
  const prompt = createInterface({ input: stdin, output: stdout });
  try {
    stdout.write(`\nSẽ gửi đúng 1 email kiểm thử đến: ${address}\n`);
    stdout.write("Email này không chứa invitation token và không tạo lời mời Workspace.\n");
    const answer = (await prompt.question("Nhập lại chính xác địa chỉ trên để xác nhận: ")).trim();
    if (answer.toLowerCase() !== address.toLowerCase()) throw new Error("RECIPIENT_CONFIRMATION_MISMATCH");
  } finally {
    prompt.close();
  }
}

async function main() {
  let args;
  try {
    args = readArguments(process.argv.slice(2));
  } catch (error) {
    if (error.message === "INVALID_RECIPIENT") {
      stdout.write("Địa chỉ --to không hợp lệ.\n");
    } else {
      stdout.write("Tham số không hợp lệ. Dùng --help để xem cách chạy.\n");
    }
    process.exitCode = 2;
    return;
  }

  if (args.help) {
    usage();
    return;
  }

  let config;
  try {
    config = getSmtpConfig();
  } catch (error) {
    if (typeof error.message === "string" && error.message.startsWith("MISSING_CONFIG:")) {
      stdout.write(`Thiếu cấu hình SMTP: ${error.message.slice("MISSING_CONFIG:".length)}\n`);
    } else {
      stdout.write("Cấu hình SMTP không hợp lệ. Kiểm tra tên biến và địa chỉ người gửi; giá trị bí mật không được in ra.\n");
    }
    process.exitCode = 2;
    return;
  }

  if (args.mode === "send") {
    try {
      await confirmRecipient(args.to);
    } catch (error) {
      stdout.write(error.message === "INTERACTIVE_CONFIRMATION_REQUIRED"
        ? "Chế độ gửi yêu cầu PowerShell terminal tương tác để xác nhận người nhận.\n"
        : "Đã hủy gửi vì địa chỉ xác nhận không khớp.\n");
      process.exitCode = 2;
      return;
    }
  }

  let nodemailer;
  try {
    ({ default: nodemailer } = await import("nodemailer"));
  } catch {
    stdout.write("Không tìm thấy dependency nodemailer. Chạy npm install trong thư mục dự án trước.\n");
    process.exitCode = 2;
    return;
  }

  const transport = nodemailer.createTransport({
    host: config.host,
    port: SMTP_PORT,
    secure: true,
    auth: { user: config.user, pass: config.pass },
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
  });

  try {
    stdout.write("Đang kiểm tra kết nối TLS và xác thực SMTP...\n");
    await transport.verify();
    stdout.write("PASS: SMTP connection, TLS and authentication verified.\n");

    if (args.mode === "verify") {
      stdout.write("VERIFY ONLY: không có email nào được gửi.\n");
      return;
    }

    const sentAt = new Date().toISOString();
    const subject = "[OBSIDIAN NETWORK] Kiểm tra gửi email Workspace Invitation";
    const text = [
      "Đây là email kiểm thử SMTP của OBSIDIAN NETWORK.",
      "",
      "Email này chỉ xác nhận máy chủ SMTP đã chấp nhận một thư kiểm thử.",
      "Không có Workspace, invitation hoặc invitation token nào được tạo.",
      `Thời điểm kiểm thử (UTC): ${sentAt}`,
      "",
      "Anh/chị có thể bỏ qua email này.",
    ].join("\n");
    const html = `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#17191d"><h2>OBSIDIAN NETWORK</h2><p>Đây là email kiểm thử SMTP cho tính năng Workspace Invitation.</p><p>Email này không tạo Workspace, invitation hoặc invitation token.</p><p><small>Thời điểm kiểm thử (UTC): ${sentAt}</small></p><p>Anh/chị có thể bỏ qua email này.</p></div>`;

    const result = await transport.sendMail({
      from: { name: config.senderName, address: config.from },
      to: args.to,
      subject,
      text,
      html,
      headers: { "X-Obsidian-SMTP-Diagnostic": "workspace-invitation" },
    });

    const accepted = (result.accepted ?? []).some((recipient) => {
      if (typeof recipient === "string") return recipient.toLowerCase() === args.to.toLowerCase();
      if (!recipient || typeof recipient !== "object" || !("address" in recipient)) return false;
      return typeof recipient.address === "string" && recipient.address.toLowerCase() === args.to.toLowerCase();
    });

    if (!accepted) {
      stdout.write("FAIL: SMTP server did not report the requested recipient as accepted.\n");
      process.exitCode = 1;
      return;
    }

    stdout.write("PASS: SMTP server accepted the diagnostic email for the requested recipient.\n");
    stdout.write("NEXT: kiểm tra Inbox và Spam. SMTP acceptance không bảo đảm email đã vào Inbox.\n");
  } catch (error) {
    const code = safeErrorCode(error);
    const responseCode = safeResponseCode(error);
    stdout.write(`FAIL: SMTP operation failed (${code}${responseCode ? `, response ${responseCode}` : ""}).\n`);
    stdout.write("Không in thông tin xác thực hoặc nội dung phản hồi SMTP.\n");
    process.exitCode = 1;
  } finally {
    transport.close();
  }
}

await main();
