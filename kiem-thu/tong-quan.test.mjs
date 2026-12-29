
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);

const read = (relativePath) =>
  readFile(path.join(root, relativePath), "utf8");

test(
  "Dashboard validates the server user before reading the private profile",
  async () => {
    const page = await read("src/app/dashboard/page.tsx");

    assert.match(page, /await connection\(\)/);
    assert.match(page, /supabase\.auth\.getUser\(\)/);
    assert.match(
      page,
      /redirect\("\/login\?next=%2Fdashboard"\)/
    );

    assert.match(page, /\.from\("profiles"\)/);
    assert.match(page, /\.eq\("id", user\.id\)/);
    assert.match(page, /maybeSingle\(\)/);

    assert.ok(
      page.indexOf("supabase.auth.getUser()") <
        page.indexOf('.from("profiles")'),
      "Dashboard phải xác thực người dùng trước khi truy vấn profile"
    );

    assert.match(
      page,
      /robots:\s*\{\s*index:\s*false,\s*follow:\s*false\s*\}/
    );

    assert.doesNotMatch(
      page,
      /service_role|SERVICE_ROLE|sb_secret_/i
    );
  }
);

test(
  "Dashboard hiển thị Workspace và thông báo với dữ liệu thực",
  async () => {
    const shell = await read(
      "src/components/dashboard/dashboard-shell.tsx"
    );

    assert.doesNotMatch(shell, />\s*MODULE \d/i);
    assert.match(shell, /unreadNotificationCount/);
    assert.match(shell, /href="\/notifications"/);
    assert.match(shell, /Workspace/i);

    assert.doesNotMatch(
      shell,
      /\b(?:mock|fake)\b|0 thông báo|0 Workspace/i
    );
  }
);

test(
  "Dashboard quick links có các route tài khoản và Workspace",
  async () => {
    const shell = await read(
      "src/components/dashboard/dashboard-shell.tsx"
    );

    assert.match(shell, /href="\/profile"/);
    assert.match(
      shell,
      /href="\/account\/deletion-request"/
    );

    assert.match(
      shell,
      /href="\/workspace/,
      "Dashboard phải có liên kết Workspace"
    );

    assert.match(shell, /href="\/notifications/);

    assert.doesNotMatch(
      shell,
      /href="\/admin(?:\/|")/
    );
  }
);

test(
  "Dashboard loading state và guest smoke coverage được kiểm tra",
  async () => {
    const loading = await read(
      "src/app/dashboard/loading.tsx"
    );

    const smoke = await read(
      "scripts/smoke-check.mjs"
    );

    assert.match(loading, /role="status"/);

    // URL cũ phải chuyển hướng về URL chuẩn.
    assert.match(
      smoke,
      /checkCanonicalRedirect\(\s*"\/dashboard"\s*,\s*"\/overview"\s*\)/
    );

    // URL chuẩn phải được bảo vệ khi chưa đăng nhập.
    assert.match(
      smoke,
      /checkProtected\("\/overview"\)/
    );
  }
);

test(
  "Dashboard giữ monogram ON thẳng trong hình kim cương xoay",
  async () => {
    const shell = await read(
      "src/components/dashboard/dashboard-shell.tsx"
    );

    const css = await read(
      "src/components/dashboard/dashboard.module.css"
    );

    assert.match(
      shell,
      /className=\{styles\.welcomeMarkText\}>ON<\/span>/
    );

    assert.match(
      css,
      /\.welcomeMark\s*\{[^}]*transform:\s*rotate\(45deg\)/s
    );

    assert.match(
      css,
      /\.welcomeMarkText\s*\{[^}]*transform:\s*rotate\(-45deg\)/s
    );
  }
);


test(
  "Dashboard summarizes unread counts from Workspace and System Notifications separately",
  async () => {
    const page = await read("src/app/dashboard/page.tsx");
    const shell = await read("src/components/dashboard/dashboard-shell.tsx");

    assert.match(page, /supabase\.rpc\("count_my_unread_notifications"\)/);
    assert.match(page, /supabase\.rpc\("count_my_unread_system_notifications"\)/);
    assert.match(page, /systemUnreadNotificationCount/);
    assert.ok(
      page.indexOf("supabase.auth.getUser()") <
        page.indexOf('supabase.rpc("count_my_unread_system_notifications")'),
      "Dashboard chỉ đọc số chưa đọc sau khi xác thực User Portal"
    );

    assert.match(shell, /systemUnreadNotificationCount: number \| null/);
    assert.match(shell, /const totalUnreadNotificationCount =/);
    assert.match(shell, /unreadNotificationCount === null \|\| systemUnreadNotificationCount === null/);
    assert.match(shell, /Workspace:[\s\S]*Hệ thống:/);
    assert.match(shell, /Hộp thư gồm thông báo Workspace[\s\S]*thông báo hệ thống/);
  }
);
