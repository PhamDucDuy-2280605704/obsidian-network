import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("User/Admin account disclosure controls keep descriptive accessible names on mobile", async () => {
  const userTopbar = await read("src/components/private/private-topbar.tsx");
  const adminShell = await read("src/components/admin/admin-shell.tsx");
  const userCss = await read("src/components/private/private-topbar.module.css");
  const adminCss = await read("src/components/admin/admin.module.css");

  assert.match(userTopbar, /<summary aria-label=\{email \? `Mở menu tài khoản: \$\{email\}` : "Mở menu tài khoản"\}>/);
  assert.match(adminShell, /<summary aria-label=\{email \? `Mở menu Platform Admin: \$\{email\}` : "Mở menu Platform Admin"\}>/);
  assert.match(adminShell, /title=\{item\.label\}/);
  assert.match(userCss, /@media\s*\(max-width:\s*800px\)[\s\S]*?\.accountEmail\{display:none\}/);
  assert.match(adminCss, /@media\s*\(max-width:\s*600px\)[\s\S]*?\.accountIdentity\s*\{\s*display:\s*none/s);
  assert.match(adminCss, /\.sidebarLink,\s*\.sidebarLinkActive\s*\{[^}]*font-size:\s*13px/s);
});

test("Workspace mobile layout constrains grid items and allows long status/slug text to wrap", async () => {
  const workspaceCss = await read("src/app/workspaces/[workspaceId]/workspace.module.css");
  assert.match(workspaceCss, /\.workspacePage \.workspaceLayout\s*\{[^}]*min-width:\s*0/s);
  assert.match(workspaceCss, /\.railNav\s*\{[^}]*min-width:\s*0/s);
  assert.match(workspaceCss, /\.railNav\s*\{[^}]*width:\s*100%/s);
  assert.match(workspaceCss, /\.contextHeader\s*\{\s*flex-wrap:\s*wrap;\s*\}/);
  assert.match(workspaceCss, /\.pageHeader p\s*\{[^}]*overflow-wrap:\s*anywhere/s);
  assert.match(workspaceCss, /\.memberRow\s*\{[^}]*min-width:\s*0/s);
});

test("Responsive E2E waits for resolved page content and reports overflow offenders", async () => {
  const e2e = await read("scripts/permission-matrix-e2e.mjs");
  assert.match(e2e, /const UI_VIEWPORTS = \[320, 375, 768, 1024, 1440\]/);
  assert.match(e2e, /async function auditResponsiveAccessibility\(/);
  assert.match(e2e, /page\.waitForFunction\(/);
  assert.match(e2e, /loadingShellVisible/);
  assert.match(e2e, /visibleElements\("main, \[role=main\]"\)/);
  assert.match(e2e, /overflowingElements/);
  assert.match(e2e, /phần tử vượt biên/);
  assert.match(e2e, /await page\.keyboard\.press\("Tab"\)/);
  assert.match(e2e, /\/notifications\/preferences/);
  assert.match(e2e, /\/admin\/settings/);
});
