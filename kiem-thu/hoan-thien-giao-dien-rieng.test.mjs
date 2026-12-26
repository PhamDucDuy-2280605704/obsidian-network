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

test("Thông báo: dòng meta căn theo đường cơ sở, liên kết Workspace màu tím, nút đọc không nhỏ hơn 13px", async () => {
  const css = await read("src/app/notifications/notifications.module.css");
  assert.match(css, /\.itemMeta \{ align-items: baseline; font-size: var\(--on-size-caption\); \}/);
  assert.match(css, /\.itemMeta :global\(\.text-link\) \{ color: #c8aaff;/);
  assert.match(css, /\.readButton \{ font-size: var\(--on-size-caption\); \}/);
});

test("Ô chọn dùng tông tím và đoạn dưới khung danh tính có khoảng cách", async () => {
  const scale = await read("src/components/private/private-scale.module.css");
  assert.match(scale, /\.scale input\[type="checkbox"\] \{ accent-color: #b58cff; \}/);
  assert.match(scale, /\.scale :global\(\.account-identity-notice\) \+ p \{ margin-top: 16px; \}/);
});

test("Tiêu đề trang xác thực dùng thang chữ gọn thay cho cỡ hero 68px", async () => {
  const shell = await read("src/components/auth/auth-shell.tsx");
  assert.match(shell, /<h1 className=\{`auth-title \$\{styles\.title\}`\}>/);
  const css = await read("src/components/auth/auth-shell.module.css");
  assert.match(css, /\.title \{ font-size: clamp\(34px, 4vw, 48px\) !important;/);
});

test("Khu vực private không tràn ngang khi tiêu đề thẻ chứa email dài", async () => {
  const scale = await read("src/components/private/private-scale.module.css");
  assert.match(scale, /\.scale :global\(\.account-container\) \{ grid-template-columns: minmax\(0, 1fr\); \}/);
  assert.match(scale, /\.scale :global\(\.account-card-heading\) h2 \{ overflow-wrap: anywhere; \}/);
});
