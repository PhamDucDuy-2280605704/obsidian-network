import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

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
    assert.ok(deletionMailer.includes(`process.env.${key}`), `Account-deletion mailer baseline must use ${key}`);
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
