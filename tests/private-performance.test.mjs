import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("Các truy vấn độc lập của Dashboard, Workspace list và Workspace chi tiết chạy song song", async () => {
  const dashboard = await read("src/app/dashboard/page.tsx");
  assert.match(dashboard, /await Promise\.all\(\[\s*supabase\.from\("profiles"\)/);
  assert.match(dashboard, /supabase\.rpc\("count_my_unread_notifications"\)/);

  const list = await read("src/app/workspaces/page.tsx");
  assert.match(list, /await Promise\.all\(\[\s*supabase\s*\.from\("workspaces"\)/);

  const detail = await read("src/app/workspaces/[workspaceId]/page.tsx");
  assert.match(detail, /await Promise\.all\(\[/);
  assert.match(detail, /supabase\.rpc\("list_workspace_members"/);
  // Quyền truy cập vẫn được kiểm tra ngay sau khi các truy vấn song song hoàn tất.
  const afterBatch = detail.slice(detail.indexOf("await Promise.all(["));
  assert.ok(afterBatch.indexOf("notFound()") > 0 && afterBatch.indexOf("notFound()") < afterBatch.indexOf("const members ="));
  // Lời mời chỉ tải cho Owner (phụ thuộc vai trò nên là lượt chờ riêng).
  assert.match(detail, /if \(isOwner\) \{\s*const \{ data, error \} = await supabase\.rpc\("list_workspace_invitations"/);
});

test("Màn hình chờ của các trang private giữ thanh điều hướng và không còn chữ vỡ mã", async () => {
  const skeleton = await read("src/components/private/private-topbar.tsx");
  assert.match(skeleton, /export function PrivateTopbarSkeleton/);
  const files = [
    "src/app/workspaces/page.tsx",
    "src/app/workspaces/[workspaceId]/page.tsx",
    "src/app/workspace-invitations/accept/page.tsx",
    "src/app/account/profile/page.tsx",
    "src/app/account/deletion-request/page.tsx",
    "src/app/notifications/loading.tsx",
    "src/app/notifications/preferences/loading.tsx",
  ];
  for (const file of files) {
    const source = await read(file);
    assert.match(source, /<PrivateLoading current="/, `${file} phải dùng PrivateLoading`);
    assert.doesNotMatch(source, /Ã[\u0080-\u00bf]|Ä[\u0080-\u00bf]|áº|á»/, `${file} có dấu hiệu vỡ mã UTF-8`);
  }
  const dashboardLoading = await read("src/app/dashboard/loading.tsx");
  assert.match(dashboardLoading, /<PrivateTopbarSkeleton current="dashboard" \/>/);
});
