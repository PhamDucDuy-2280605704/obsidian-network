import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("Quản lý người dùng phân trang, không giới hạn ở 200 tài khoản đầu tiên", async () => {
  const source = await read("src/app/admin/users/page.tsx");
  assert.match(source, /const PAGE_SIZE = 50/);
  assert.match(source, /const AUTH_PAGE_SIZE = 200/);
  assert.match(source, /for \(let authPage = 1; authPage <= MAX_AUTH_PAGES; authPage \+= 1\)/);
  assert.match(source, /service\.auth\.admin\.listUsers\(\{ page: authPage, perPage: AUTH_PAGE_SIZE \}\)/);
  assert.match(source, /toLocaleLowerCase\("vi"\)\.includes\(normalizedQuery\)/);
  assert.match(source, /buildPageHref\(query, page \+ 1\)/);
  assert.match(source, /adminLookupError/);
});

test("Tìm kiếm người nhận thông báo theo email qua nhiều trang Auth Users", async () => {
  const source = await read("src/app/admin/notifications/actions.ts");
  assert.match(source, /export async function adminSearchNotificationRecipients/);
  assert.match(source, /RESULT_PAGE_SIZE = 25/);
  assert.match(source, /service\.auth\.admin\.listUsers\(\{ page: authPage, perPage: AUTH_PAGE_SIZE \}\)/);
  assert.match(source, /email\.toLocaleLowerCase\("vi"\)\.includes\(query\)/);
  assert.match(source, /hasNextPage:/);
});

test("Phát thông báo bắt buộc chọn rõ toàn hệ thống hoặc một tài khoản", async () => {
  const action = await read("src/app/admin/notifications/actions.ts");
  const picker = await read("src/components/admin/notification-recipient-picker.tsx");
  const page = await read("src/app/admin/notifications/page.tsx");
  assert.match(action, /recipientMode !== "all" && recipientMode !== "specific"/);
  assert.match(action, /service\.auth\.admin\.getUserById\(submittedTargetUserId\)/);
  assert.match(action, /admin_create_system_notification/);
  assert.match(picker, /name="recipient_mode" value=\{mode\}/);
  assert.match(picker, /mode === "specific" && !selected/);
  assert.match(page, /NotificationRecipientPicker/);
  assert.doesNotMatch(page, /defaultValue=""[\s\S]*Toàn bộ người dùng/);
});

test("Giao diện giữ nguyên xác nhận xóa XOA và không hiện thao tác nếu không xác minh được Admin", async () => {
  const source = await read("src/app/admin/users/page.tsx");
  assert.match(source, /name="confirmation" type="text"[^>]*pattern="XOA"[^>]*required/);
  assert.match(source, /adminLookupError \? <span className=\{styles\.deleteHint\}/);
  assert.match(source, /Tạm ẩn thao tác khi chưa xác minh được quyền Admin/);
});


test("Bộ chọn người nhận hỗ trợ quay lại trang kết quả trước", async () => {
  const picker = await read("src/components/admin/notification-recipient-picker.tsx");
  assert.match(picker, /disabled=\{page <= 1 \|\| isPending\}/);
  assert.match(picker, /onClick=\{\(\) => searchRecipients\(page - 1\)\}/);
  assert.match(picker, /onClick=\{\(\) => searchRecipients\(page \+ 1\)\}/);
});
