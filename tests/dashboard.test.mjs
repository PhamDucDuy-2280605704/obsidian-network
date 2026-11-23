import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("Dashboard validates the server user before reading the private profile", async () => {
  const page = await read("src/app/dashboard/page.tsx");

  assert.match(page, /await connection\(\)/);
  assert.match(page, /supabase\.auth\.getUser\(\)/);
  assert.match(page, /redirect\("\/login\?next=%2Fdashboard"\)/);
  assert.match(page, /from\("profiles"\)/);
  assert.match(page, /\.eq\("id", user\.id\)/);
  assert.match(page, /maybeSingle\(\)/);
  assert.ok(
    page.indexOf("supabase.auth.getUser()") < page.indexOf('from("profiles")'),
    "Dashboard must authenticate before querying profile data",
  );
  assert.match(page, /robots: \{ index: false, follow: false \}/);
  assert.doesNotMatch(page, /service_role|SERVICE_ROLE|sb_secret_/i);
});

test("Dashboard does not invent Workspace or notification data", async () => {
  const shell = await read("src/components/dashboard/dashboard-shell.tsx");

  assert.match(shell, /Module 4/);
  assert.match(shell, /chưa thể xác định hoặc thống kê Workspace/);
  assert.match(shell, /Module 5/);
  assert.match(shell, /không hiển thị số lượng hay nội dung thông báo giả/);
  assert.doesNotMatch(shell, /\b(?:mock|fake)\b|0 thông báo|0 Workspace/i);
});

test("Dashboard quick links target only implemented account routes", async () => {
  const shell = await read("src/components/dashboard/dashboard-shell.tsx");

  assert.match(shell, /href="\/account\/profile"/);
  assert.match(shell, /href="\/account\/deletion-request"/);
  assert.doesNotMatch(shell, /href="\/workspaces/);
  assert.doesNotMatch(shell, /href="\/notifications/);
  assert.doesNotMatch(shell, /href="\/admin/);
});

test("Dashboard loading state and guest smoke coverage are present", async () => {
  const loading = await read("src/app/dashboard/loading.tsx");
  const smoke = await read("scripts/smoke-check.mjs");

  assert.match(loading, /role="status"/);
  assert.match(smoke, /checkProtected\("\/dashboard"\)/);
});

test("Dashboard keeps its ON monogram upright inside the rotated diamond", async () => {
  const shell = await read("src/components/dashboard/dashboard-shell.tsx");
  const css = await read("src/components/dashboard/dashboard.module.css");

  assert.match(shell, /className={styles\.welcomeMarkText}>ON<\/span>/);
  assert.match(css, /\.welcomeMark\s*\{[^}]*transform:\s*rotate\(45deg\)/s);
  assert.match(css, /\.welcomeMarkText\s*\{[^}]*transform:\s*rotate\(-45deg\)/s);
});
