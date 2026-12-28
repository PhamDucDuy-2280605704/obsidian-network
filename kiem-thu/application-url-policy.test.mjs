import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative) => readFile(path.join(root, relative), "utf8");
const loopbackV4Host = ["127", "0", "0", "1"].join(".");

async function loadUrlPolicy() {
  const ts = createRequire(import.meta.url)("typescript");
  const source = await read("src/lib/app-url.ts");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`;
  return import(moduleUrl);
}


async function loadAccountDeletionUrlBuilder() {
  const ts = createRequire(import.meta.url)("typescript");
  const policySource = await read("src/lib/app-url.ts");
  const policyCompiled = ts.transpileModule(policySource, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const policyUrl = `data:text/javascript;base64,${Buffer.from(policyCompiled).toString("base64")}`;

  const deletionSource = await read("src/lib/account/confirmation-url.ts");
  const deletionCompiled = ts.transpileModule(deletionSource, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText.replace('"@/lib/app-url"', JSON.stringify(policyUrl));
  const deletionUrl = `data:text/javascript;base64,${Buffer.from(deletionCompiled).toString("base64")}`;
  return import(deletionUrl);
}

function functionSection(source, name, nextName) {
  const start = source.indexOf(`export async function ${name}(`);
  assert.ok(start >= 0, `Missing action ${name}`);
  const end = nextName ? source.indexOf(`export async function ${nextName}(`, start + 1) : source.length;
  assert.ok(end > start, `Cannot isolate action ${name}`);
  return source.slice(start, end);
}

test("Production public application URLs require an explicit HTTPS public origin", async () => {
  const { resolvePublicApplicationBaseUrl, buildPublicApplicationUrl } = await loadUrlPolicy();
  assert.equal(resolvePublicApplicationBaseUrl("https://app.example.com", "production")?.origin, "https://app.example.com");
  assert.equal(resolvePublicApplicationBaseUrl("https://obsidian-network-two.vercel.app", "production")?.origin, "https://obsidian-network-two.vercel.app");
  assert.equal(buildPublicApplicationUrl("/reset-password", "https://app.example.com", "production"), "https://app.example.com/reset-password");
  assert.equal(resolvePublicApplicationBaseUrl(undefined, "production"), null);
  assert.equal(buildPublicApplicationUrl("/reset-password", undefined, "production"), null);
});

test("Production rejects HTTP, loopback, private addresses and non-origin URL parts", async () => {
  const { resolvePublicApplicationBaseUrl } = await loadUrlPolicy();
  const invalid = [
    "http://app.example.com",
    "https://localhost",
    `https://${loopbackV4Host}`,
    "https://10.0.0.4",
    "https://172.16.0.2",
    "https://192.168.1.10",
    "https://169.254.1.3",
    "https://[::1]",
    "https://[fd00::1]",
    "https://[fe80::1]",
    "https://192.0.2.10",
    "https://app.local",
    "https://app.internal",
    "https://app.corp",
    "https://app.lan",
    "https://app.home",
    "https://app.arpa",
    "https://app.onion",
    "https://app.example",
    "https://_invalid.example.com",
    "https://example.com.",
    "https://app.example.com/path",
    "https://user:secret@app.example.com",
    "https://app.example.com?tenant=one",
    "https://app.example.com#fragment",
    "ftp://app.example.com",
    "https:app.example.com",
    "not a URL",
  ];
  for (const candidate of invalid) assert.equal(resolvePublicApplicationBaseUrl(candidate, "production"), null, candidate);
});

test("Development defaults to localhost and limits plain HTTP to loopback", async () => {
  const { resolvePublicApplicationBaseUrl } = await loadUrlPolicy();
  assert.equal(resolvePublicApplicationBaseUrl(undefined, "development")?.origin, "http://localhost:3000");
  assert.equal(resolvePublicApplicationBaseUrl("http://localhost:3100", "development")?.origin, "http://localhost:3100");
  assert.equal(resolvePublicApplicationBaseUrl("http://[::1]:3000", "development")?.origin, "http://[::1]:3000");
  assert.equal(resolvePublicApplicationBaseUrl(`http://${loopbackV4Host}:3000`, "development"), null);
  assert.equal(resolvePublicApplicationBaseUrl("http://external.example.com", "development"), null);
  assert.equal(resolvePublicApplicationBaseUrl("https://external.example.com", "development")?.origin, "https://external.example.com");
});

test("Absolute URL builder accepts trusted relative paths only", async () => {
  const { buildPublicApplicationUrl } = await loadUrlPolicy();
  assert.equal(buildPublicApplicationUrl("/workspace-invitations/accept?token=abc", "https://app.example.com", "production"), "https://app.example.com/workspace-invitations/accept?token=abc");
  for (const candidate of ["https://evil.example", "//evil.example/path", "\\\\evil.example", "http://evil.example", "relative/path"]) {
    assert.equal(buildPublicApplicationUrl(candidate, "https://app.example.com", "production"), null, candidate);
  }
});

test("Workspace invitation uses the shared validated application origin", async () => {
  const source = await read("src/app/actions/workspaces.ts");
  assert.match(source, /import \{ resolvePublicApplicationBaseUrl \} from "@\/lib\/app-url"/);
  const helper = source.slice(source.indexOf("function workspaceAppUrl"), source.indexOf("async function deliverInvitation"));
  assert.match(helper, /return resolvePublicApplicationBaseUrl\(\)/);
  assert.doesNotMatch(helper, /new URL\(configured\)|WORKSPACE_APP_URL\?\./);
});

test("Admin reset actions fail closed before audit or email when the public URL is invalid", async () => {
  const source = await read("src/app/admin/actions.ts");
  assert.match(source, /import \{ buildPublicApplicationUrl \} from "@\/lib\/app-url"/);

  const targetReset = functionSection(source, "adminSendPasswordResetAction", "adminCreateSystemNotificationAction");
  assert.match(targetReset, /const resetRedirectUrl = buildPublicApplicationUrl\("\/reset-password"\)/);
  assert.match(targetReset, /if \(!resetRedirectUrl\) redirect\("\/admin\/users\?status=reset-url-config"\)/);
  assert.ok(targetReset.indexOf("if (!resetRedirectUrl)") < targetReset.indexOf("writeAdminLog("));
  assert.ok(targetReset.indexOf("if (!resetRedirectUrl)") < targetReset.indexOf("resetPasswordForEmail("));
  assert.match(targetReset, /redirectTo:\s*resetRedirectUrl/);
  assert.doesNotMatch(targetReset, /http:\/\/localhost:3000/);

  const ownReset = functionSection(source, "adminRequestOwnPasswordResetAction", "adminSetWorkspaceArchivedAction");
  assert.match(ownReset, /const resetRedirectUrl = buildPublicApplicationUrl\("\/reset-password"\)/);
  assert.match(ownReset, /if \(!resetRedirectUrl\) redirect\("\/admin\/profile\?status=reset-url-config"\)/);
  assert.ok(ownReset.indexOf("if (!resetRedirectUrl)") < ownReset.indexOf("writeAdminLog("));
  assert.ok(ownReset.indexOf("if (!resetRedirectUrl)") < ownReset.indexOf("resetPasswordForEmail("));
  assert.match(ownReset, /redirectTo:\s*resetRedirectUrl/);
  assert.doesNotMatch(ownReset, /http:\/\/localhost:3000/);

  const usersPage = await read("src/app/admin/users/page.tsx");
  const profilePage = await read("src/app/admin/profile/page.tsx");
  assert.match(usersPage, /"reset-url-config": "Thiếu WORKSPACE_APP_URL HTTPS hợp lệ\. Chưa gửi email đặt lại mật khẩu\."/);
  assert.match(profilePage, /"reset-url-config": "Thiếu WORKSPACE_APP_URL HTTPS hợp lệ\. Chưa gửi email đặt lại mật khẩu\."/);
});


test("Account deletion confirmation links use the shared policy and retain strict token-format validation", async () => {
  const { buildAccountDeletionConfirmationUrl } = await loadAccountDeletionUrlBuilder();
  const token = "A".repeat(43);
  assert.equal(
    buildAccountDeletionConfirmationUrl(token, "https://app.example.com", "production"),
    `https://app.example.com/confirm-deletion?token=${token}`,
  );
  assert.equal(buildAccountDeletionConfirmationUrl(token, undefined, "production"), null);
  assert.equal(buildAccountDeletionConfirmationUrl(token, "http://app.example.com", "production"), null);
  assert.equal(buildAccountDeletionConfirmationUrl(token, "https://[fd00::1]", "production"), null);
  assert.equal(
    buildAccountDeletionConfirmationUrl(token, undefined, "development"),
    `http://localhost:3000/confirm-deletion?token=${token}`,
  );
  for (const invalid of ["", "too-short", "A".repeat(129), `${"A".repeat(42)}/`]) {
    assert.equal(buildAccountDeletionConfirmationUrl(invalid, "https://app.example.com", "production"), null);
  }

  const source = await read("src/lib/account/confirmation-url.ts");
  assert.match(source, /import \{ buildPublicApplicationUrl \} from "@\/lib\/app-url"/);
  assert.match(source, /buildPublicApplicationUrl\("\/confirm-deletion", configuredAppUrl, nodeEnv\)/);
  assert.match(source, /TOKEN_PATTERN\.test\(token\)/);
});

test("Deployment guidance and environment example document the canonical Production URL", async () => {
  const envExample = await read(".env.example");
  const deployment = await read("docs/DEPLOYMENT.md");
  assert.match(envExample, /^WORKSPACE_APP_URL=/m);
  assert.equal((envExample.match(/^WORKSPACE_APP_URL=/gm) || []).length, 1);
  assert.match(deployment, /WORKSPACE_APP_URL.*Admin password reset/i);
  assert.match(deployment, /URL.*HTTPS công khai.*không kèm credential, path, query hoặc fragment/i);
});
