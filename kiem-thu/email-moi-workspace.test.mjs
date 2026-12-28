import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");
const smtpScript = await read("scripts/test-workspace-invitation-smtp.mjs");

test("SMTP diagnostic CLI is inert during Node test auto-discovery", () => {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(
    process.execPath,
    ["--test", "scripts/test-workspace-invitation-smtp.mjs"],
    { cwd: root, env, encoding: "utf8", timeout: 20_000, windowsHide: true },
  );
  assert.ifError(result.error);
  assert.equal(result.signal, null, `${result.stdout ?? ""}\n${result.stderr ?? ""}`);
  assert.equal(result.status, 0, `SMTP CLI was not inert:\n${result.stdout ?? ""}\n${result.stderr ?? ""}`);
  assert.doesNotMatch(`${result.stdout ?? ""}\n${result.stderr ?? ""}`,
    /Thiếu cấu hình SMTP|Đang kiểm tra kết nối TLS|Sẽ gửi đúng 1 email kiểm thử/i);
});

test("SMTP diagnostic uses server-only variables and implicit TLS", () => {
  for (const key of [
    "OBSIDIAN_AUTH_SMTP_HOST",
    "OBSIDIAN_AUTH_SMTP_USER",
    "OBSIDIAN_AUTH_SMTP_PASS",
    "OBSIDIAN_AUTH_SMTP_FROM",
  ]) assert.ok(smtpScript.includes(`process.env.${key}`), `Missing ${key}`);
  assert.match(smtpScript, /OBSIDIAN_AUTH_SMTP_SENDER_NAME/);
  assert.match(smtpScript, /const SMTP_PORT = 465/);
  assert.match(smtpScript, /port:\s*SMTP_PORT/);
  assert.match(smtpScript, /secure:\s*true/);
  assert.match(smtpScript, /await transport\.verify\(\)/);
  assert.match(smtpScript, /await import\("nodemailer"\)/);
});

test("SMTP sending requires explicit mode and interactive recipient confirmation", () => {
  assert.match(smtpScript, /args\.mode === "send"/);
  assert.match(smtpScript, /args\.to/);
  assert.match(smtpScript, /await confirmRecipient\(args\.to\)/);
  assert.match(smtpScript, /RECIPIENT_CONFIRMATION_MISMATCH/);
  assert.match(smtpScript, /INTERACTIVE_CONFIRMATION_REQUIRED/);
  assert.match(smtpScript, /VERIFY ONLY: không có email nào được gửi/);
});

test("SMTP diagnostic never creates invitation or accesses Supabase", () => {
  assert.doesNotMatch(smtpScript, /supabase|createWorkspace|invitation_token|token_hash/i);
  assert.match(smtpScript, /Không có Workspace, invitation hoặc invitation token nào được tạo/);
  assert.match(smtpScript, /transport\.close\(\)/);
});

test("SMTP diagnostic never prints configured secrets or raw server responses", () => {
  assert.match(smtpScript, /Không in thông tin xác thực hoặc nội dung phản hồi SMTP/);
  assert.doesNotMatch(smtpScript, /console\.(log|error)\(\s*(?:config|error\.message|error\.response)/);
  assert.match(smtpScript, /safeErrorCode/);
});

test("Production Workspace Invitation reuses the existing server-only SMTP account", async () => {
  const mailer = await read("src/lib/workspaces/mailer.ts");
  const deletionMailer = await read("src/lib/account/deletion-email.ts");
  const docs = await read("docs/DEPLOYMENT.md");
  const packageJson = JSON.parse(await read("package.json"));
  assert.match(mailer, /import nodemailer from "nodemailer"/);
  for (const key of [
    "OBSIDIAN_AUTH_SMTP_HOST",
    "OBSIDIAN_AUTH_SMTP_USER",
    "OBSIDIAN_AUTH_SMTP_PASS",
    "OBSIDIAN_AUTH_SMTP_FROM",
    "OBSIDIAN_AUTH_SMTP_SENDER_NAME",
  ]) {
    assert.ok(mailer.includes(`process.env.${key}`), `Invitation mailer must read ${key}`);
    assert.ok(deletionMailer.includes(`process.env.${key}`), `Deletion mailer must read ${key}`);
  }
  assert.match(mailer, /port:\s*465/);
  assert.match(mailer, /secure:\s*true/);
  assert.match(deletionMailer, /port:\s*465,\s*secure:\s*true/);
  assert.match(mailer, /provider === "smtp"[\s\S]*?sendConfiguredSmtp/);
  assert.match(mailer, /NODE_ENV === "production" \? "smtp" : "local-smtp"/);
  assert.match(mailer, /provider === "resend"[\s\S]*?sendResend/);
  assert.match(mailer, /transport\.close\(\)/);
  assert.match(mailer, /X-Obsidian-Invitation-ID/);
  assert.match(docs, /Production mặc định là `smtp`/);
  assert.match(docs, /tái sử dụng cùng SMTP account/);
  assert.equal(packageJson.dependencies.nodemailer, "10.6.5");
});

test("Invitation SMTP failures never become a false delivery success", async () => {
  const mailer = await read("src/lib/workspaces/mailer.ts");
  const actions = await read("src/app/actions/workspaces.ts");
  assert.match(mailer, /if \(!host \|\| !user \|\| !pass \|\| !from/);
  assert.match(mailer, /normalizeConfiguredSmtpError/);
  assert.match(mailer, /rate_limited/);
  assert.match(mailer, /invalid_recipient/);
  assert.match(mailer, /provider_unavailable/);
  assert.match(actions, /p_delivery_status: "failed"/);
  assert.match(actions, /p_delivery_status: "sent"/);
  assert.match(actions, /if \(recordError\) redirect\(\`\$\{input\.redirectPath\}\?status=invitation-queued\`\)/);
});

test("SMTP accepted-recipient parsing safely handles Nodemailer response types", async () => {
  const mailer = await read("src/lib/workspaces/mailer.ts");
  assert.match(mailer, /function acceptedRecipientAddress\(recipient: unknown\): string \| null/);
  assert.match(mailer, /if \(typeof recipient === "string"\) return recipient/);
  assert.match(mailer, /recipient === null \|\| typeof recipient !== "object" \|\| !\("address" in recipient\)/);
  assert.match(mailer, /const address = recipient\.address;\s*return typeof address === "string" \? address : null;/);
  assert.match(mailer, /const acceptedRecipients: unknown\[\] = result\.accepted \?\? \[\];/);
  assert.match(mailer, /acceptedRecipients\.some\(\(recipient\) => \{[\s\S]*?acceptedRecipientAddress\(recipient\)/);
  assert.doesNotMatch(mailer, /typeof recipient === "string" \? recipient : recipient\.address/);
});
const emailHtmlTypeScriptModule = await import("typescript");
const emailHtmlTypeScript = emailHtmlTypeScriptModule.default ?? emailHtmlTypeScriptModule;
const emailHtmlSource = await read("src/lib/email/html.ts");
const emailHtmlCompiled = emailHtmlTypeScript.transpileModule(emailHtmlSource, {
  compilerOptions: {
    module: emailHtmlTypeScript.ModuleKind.ESNext,
    target: emailHtmlTypeScript.ScriptTarget.ES2022,
  },
}).outputText;
const emailHtmlModuleUrl = `data:text/javascript;base64,${Buffer.from(emailHtmlCompiled).toString("base64")}`;
const { escapeEmailHtml } = await import(emailHtmlModuleUrl);

test("shared email HTML escaping encodes every HTML-significant character", () => {
  assert.equal(escapeEmailHtml(`&<>"'`), "&amp;&lt;&gt;&quot;&#39;");
});

test("shared email HTML escaping neutralizes markup and quoted attribute payloads", () => {
  const payload = `<img src=x onerror="alert('x')">&`;
  assert.equal(
    escapeEmailHtml(payload),
    "&lt;img src=x onerror=&quot;alert(&#39;x&#39;)&quot;&gt;&amp;",
  );
});

test("shared email HTML escaping preserves ordinary Unicode text", () => {
  assert.equal(escapeEmailHtml("Xin chào OBSIDIAN NETWORK – lời mời Workspace"), "Xin chào OBSIDIAN NETWORK – lời mời Workspace");
});

test("Workspace Invitation template uses the shared escaper for all untrusted HTML values", async () => {
  const mailer = await read("src/lib/workspaces/mailer.ts");
  assert.match(mailer, /import \{ escapeEmailHtml \} from "@\/lib\/email\/html"/);
  assert.match(mailer, /escapeEmailHtml\(input\.workspaceName\)/);
  assert.match(mailer, /escapeEmailHtml\(input\.inviterEmail\)/);
  assert.match(mailer, /escapeEmailHtml\(input\.acceptUrl\)/);
  assert.doesNotMatch(mailer, /function escapeHtml\s*\(/);
});

test("Account Deletion template uses the shared escaper for message text and confirmation href", async () => {
  const mailer = await read("src/lib/account/deletion-email.ts");
  assert.match(mailer, /import \{ escapeEmailHtml \} from "@\/lib\/email\/html"/);
  assert.match(mailer, /escapeEmailHtml\(intro\)/);
  assert.match(mailer, /escapeEmailHtml\(confirmationUrl\)/);
  assert.match(mailer, /buildAccountDeletionConfirmationUrl\(/);
  assert.doesNotMatch(mailer, /const escapeHtml\s*=/);
});

