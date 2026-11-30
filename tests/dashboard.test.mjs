
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) =>
  readFile(path.join(root, relativePath), "utf8");

test("Dashboard validates the server user before reading the private profile", async () => {
  const page = await read("src/app/dashboard/page.tsx");

  assert.match(page, /await connection\(\)/);
  assert.match(page, /supabase\.auth\.getUser\(\)/);
  assert.match(page, /redirect\("\/login\?next=%2Fdashboard"\)/);
  assert.match(page, /\.from\("profiles"\)/);
  assert.match(page, /\.eq\("id", user\.id\)/);
  assert.match(page, /maybeSingle\(\)/);

  assert.ok(
    page.indexOf("supabase.auth.getUser()") <
      page.indexOf('.from("profiles")'),
    "Dashboard must authenticate before querying profile data",
  );

  assert.match(
    page,
    /robots:\s*\{\s*index:\s*false,\s*follow:\s*false\s*\}/,
  );

  assert.doesNotMatch(
    page,
    /service_role|SERVICE_ROLE|sb_secret_/i,
  );
});

test("Dashboard identifies Module 4 and reads the real notification count", async () => {
  const shell = await read(
    "src/components/dashboard/dashboard-shell.tsx",
  );

  assert.match(shell, /MODULE 4/i);
  assert.match(shell, /Module 5/i);
  assert.match(shell, /unreadNotificationCount/);
  assert.match(shell, /href="\/notifications"/);

  // Workspace is implemented in Module 4, so the old assertion
  // claiming Workspace cannot be identified is no longer valid.
  assert.match(
    shell,
    /Workspace/i,
    "Dashboard must contain the implemented Workspace interface",
  );

  assert.doesNotMatch(
    shell,
    /\b(?:mock|fake)\b|0 thông báo|0 Workspace/i,
  );
});

test("Dashboard quick links include implemented account and Workspace routes", async () => {
  const shell = await read(
    "src/components/dashboard/dashboard-shell.tsx",
  );

  assert.match(shell, /href="\/account\/profile"/);
  assert.match(shell, /href="\/account\/deletion-request"/);

  // Workspace routes are implemented by Module 4.
  assert.match(
    shell,
    /href="\/workspaces/,
    "Dashboard must expose the implemented Workspace routes",
  );

  assert.match(shell, /href="\/notifications/);
  assert.doesNotMatch(shell, /href="\/admin(?:\/|")/);
});

test("Dashboard loading state and guest smoke coverage are present", async () => {
  const loading = await read("src/app/dashboard/loading.tsx");
  const smoke = await read("scripts/smoke-check.mjs");

  assert.match(loading, /role="status"/);
  assert.match(
    smoke,
    /checkProtected\("\/dashboard"\)/,
  );
});

test("Dashboard keeps its ON monogram upright inside the rotated diamond", async () => {
  const shell = await read(
    "src/components/dashboard/dashboard-shell.tsx",
  );
  const css = await read(
    "src/components/dashboard/dashboard.module.css",
  );

  assert.match(
    shell,
    /className=\{styles\.welcomeMarkText\}>ON<\/span>/,
  );

  assert.match(
    css,
    /\.welcomeMark\s*\{[^}]*transform:\s*rotate\(45deg\)/s,
  );

  assert.match(
    css,
    /\.welcomeMarkText\s*\{[^}]*transform:\s*rotate\(-45deg\)/s,
  );
});
