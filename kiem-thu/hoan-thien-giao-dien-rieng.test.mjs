import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("Tên gọi nhất quán: khu vực tổng quan hiển thị là \"Tổng quan\", không lẫn \"Dashboard\"", async () => {
  const notifications = await read("src/app/notifications/page.tsx");
  assert.match(notifications, /href="\/overview">Tổng quan<\/Link>/);
  assert.match(notifications, /← Quay lại Tổng quan/);
  assert.doesNotMatch(notifications, />\s*(?:← Quay lại )?Dashboard\s*</);
  const accept = await read("src/app/workspace-invitations/accept/page.tsx");
  assert.match(accept, /Quay lại Tổng quan/);
  const dashboard = await read("src/app/dashboard/page.tsx");
  assert.match(dashboard, /title: "Tổng quan"/);
});

test("Nhãn trang Tùy chỉnh thông báo bằng tiếng Việt", async () => {
  const prefs = await read("src/app/notifications/preferences/page.tsx");
  assert.match(prefs, /OBSIDIAN NETWORK \/ THÔNG BÁO/);
  assert.doesNotMatch(prefs, /\/ NOTIFICATIONS/);
});

test("Thông báo giữ metadata rõ ràng và nút đọc đủ lớn", async () => {
  const css = await read("src/app/notifications/notifications.module.css");
  assert.match(css, /\.itemMeta \{ align-items: baseline; font-size: var\(--on-size-caption\); \}/);
  assert.match(css, /\.itemMeta :global\(\.text-link\) \{ color: #c8aaff;/);
  assert.match(css, /\.readButton \{ font-size: var\(--on-size-caption\); \}/);
  assert.match(css, /\.itemContent,\s*\.itemHeading,\s*\.itemMeta/);
});

test("Private pages use shared typography tokens without broad !important overrides", async () => {
  const scale = await read("src/components/private/private-scale.module.css");
  assert.match(scale, /\.scale h1\s*\{[^}]*font-size:\s*clamp\(34px, 4vw, 48px\)/s);
  assert.match(scale, /\.scale h2\s*\{[^}]*var\(--on-size-panel-title\)/s);
  assert.match(scale, /accent-color:\s*var\(--on-accent/);
  assert.match(scale, /\.scale :global\(\.account-identity-notice\) \+ p/);
  assert.doesNotMatch(scale, /!important/);
});

test("Auth title uses the compact page-heading type tier", async () => {
  const shell = await read("src/components/auth/auth-shell.tsx");
  assert.match(shell, /<h1 className=\{`auth-title \$\{styles\.title\}`\}>/);
  const css = await read("src/components/auth/auth-shell.module.css");
  assert.match(css, /\.title\s*\{\s*font-size:\s*clamp\(34px, 4vw, 48px\)/);
});
