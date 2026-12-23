import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("OBSIDIAN NETWORK uses one shared font family and agreed type scale", async () => {
  const css = await read("src/app/globals.css");
  assert.match(css, /--on-font-family:\s*"Segoe UI Variable",\s*"Segoe UI",\s*Arial,\s*sans-serif/);
  assert.match(css, /--on-size-caption:\s*12px/);
  assert.match(css, /--on-size-support:\s*14px/);
  assert.match(css, /--on-size-body:\s*16px/);
  assert.match(css, /--on-size-card-title:\s*18px/);
  assert.match(css, /--on-size-panel-title:\s*20px/);
  assert.match(css, /font-family:\s*var\(--on-font-family\)\s*!important/);
  assert.match(css, /--font-sans:\s*var\(--on-font-family\)/);
});

test("Admin, Dashboard, Workspace and Notifications use shared typography tokens", async () => {
  const paths = [
    "src/components/admin/admin.module.css",
    "src/components/dashboard/dashboard.module.css",
    "src/components/private/private-topbar.module.css",
    "src/components/workspaces/workspace-list.module.css",
    "src/components/workspaces/workspace-switcher.module.css",
    "src/app/notifications/notifications.module.css",
    "src/app/workspaces/[workspaceId]/workspace.module.css",
  ];
  for (const path of paths) {
    const css = await read(path);
    assert.match(css, /var\(--on-size-(?:caption|support|body|card-title|panel-title|section-title)\)/, path);
  }
});
