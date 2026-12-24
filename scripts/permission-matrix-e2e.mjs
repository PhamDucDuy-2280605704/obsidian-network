import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const ROOT = process.cwd();
const CONFIG_FILE = path.join(ROOT, ".env.e2e.local");
const PROJECT_REF = "bgmyndhwlkglqrvfunsx";
const USER_COOKIE = "obsidian-user-auth-token";
const ADMIN_COOKIE = "obsidian-admin-auth-token";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parseEnv(text) {
  const values = Object.create(null);
  for (const rawLine of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const match = line.match(/^([A-Z][A-Z0-9_]*)=(.*)$/);
    if (!match) continue;
    let value = match[2].trim();
    if (value.length >= 2 && ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))) {
      value = value.slice(1, -1);
    }
    values[match[1]] = value;
  }
  return values;
}

async function readOptionalEnv(filePath) {
  try {
    return parseEnv(await readFile(filePath, "utf8"));
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") return Object.create(null);
    throw error;
  }
}

function required(config, name) {
  const value = config[name]?.trim();
  if (!value) throw new Error(`Thiếu ${name} trong .env.e2e.local. Không nhập secret vào terminal hoặc chat.`);
  return value;
}

async function loadConfiguration() {
  const config = await readOptionalEnv(CONFIG_FILE);
  if (!Object.keys(config).length) {
    throw new Error("Không tìm thấy .env.e2e.local hoặc file đang trống. Hãy sao chép E2E-PERMISSION-CONFIG.example rồi điền tài khoản test.");
  }

  if (required(config, "E2E_CONFIRM_DEDICATED_TEST_ACCOUNTS") !== "YES") {
    throw new Error("Chỉ chạy với tài khoản test chuyên dụng; xác nhận E2E_CONFIRM_DEDICATED_TEST_ACCOUNTS=YES.");
  }
  if (required(config, "E2E_CONFIRM_HOSTED_AUTH_SIGNIN") !== "YES") {
    throw new Error("Bài test đăng nhập vào Supabase Hosted và tạo/cập nhật Auth session; xác nhận E2E_CONFIRM_HOSTED_AUTH_SIGNIN=YES.");
  }

  const localEnv = await readOptionalEnv(path.join(ROOT, ".env.local"));
  const supabaseUrlValue = process.env.NEXT_PUBLIC_SUPABASE_URL || localEnv.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrlValue) throw new Error("Không đọc được NEXT_PUBLIC_SUPABASE_URL từ process environment hoặc .env.local.");
  const supabaseUrl = new URL(supabaseUrlValue);
  const expectedHost = `${PROJECT_REF}.supabase.co`;
  if (supabaseUrl.protocol !== "https:" || supabaseUrl.hostname.toLowerCase() !== expectedHost) {
    throw new Error(`Sai Supabase target. Script chỉ cho phép Hosted project ${PROJECT_REF} (${expectedHost}); không chạy Local hoặc project khác.`);
  }

  const baseUrl = new URL(config.E2E_BASE_URL?.trim() || "http://localhost:3000");
  if (baseUrl.protocol !== "http:" || baseUrl.hostname !== "localhost" || baseUrl.username || baseUrl.password || baseUrl.search || baseUrl.hash) {
    throw new Error("E2E_BASE_URL phải là origin localhost dạng http://localhost:3000, không dùng domain Production.");
  }
  const origin = baseUrl.origin;

  const users = {
    owner: { email: required(config, "E2E_OWNER_EMAIL"), password: required(config, "E2E_OWNER_PASSWORD"), role: "Owner" },
    member: { email: required(config, "E2E_MEMBER_EMAIL"), password: required(config, "E2E_MEMBER_PASSWORD"), role: "Member" },
    viewer: { email: required(config, "E2E_VIEWER_EMAIL"), password: required(config, "E2E_VIEWER_PASSWORD"), role: "Viewer" },
    admin: { email: required(config, "E2E_ADMIN_EMAIL"), password: required(config, "E2E_ADMIN_PASSWORD"), role: "Platform Admin" },
  };
  const emails = Object.values(users).map((user) => user.email.toLowerCase());
  if (new Set(emails).size !== emails.length) throw new Error("Bốn tài khoản Owner/Member/Viewer/Admin phải là bốn tài khoản test riêng biệt.");

  const workspaceId = required(config, "E2E_WORKSPACE_ID");
  const workspaceSlug = required(config, "E2E_WORKSPACE_SLUG");
  const foreignWorkspaceId = required(config, "E2E_FOREIGN_WORKSPACE_ID");
  const foreignWorkspaceSlug = required(config, "E2E_FOREIGN_WORKSPACE_SLUG");
  if (!UUID_RE.test(workspaceId) || !UUID_RE.test(foreignWorkspaceId) || workspaceId === foreignWorkspaceId) {
    throw new Error("E2E_WORKSPACE_ID và E2E_FOREIGN_WORKSPACE_ID phải là hai UUID hợp lệ, khác nhau.");
  }
  if (!workspaceSlug || !foreignWorkspaceSlug || workspaceSlug.length > 100 || foreignWorkspaceSlug.length > 100) {
    throw new Error("Cần cung cấp slug hợp lệ cho cả hai Workspace test.");
  }

  return { origin, users, workspaceId, workspaceSlug, foreignWorkspaceId, foreignWorkspaceSlug };
}

function cookieExists(cookies, name) {
  return cookies.some((cookie) => cookie.name === name || cookie.name.startsWith(`${name}.`));
}

function assertCookieIsolation(cookies, expected) {
  const hasUser = cookieExists(cookies, USER_COOKIE);
  const hasAdmin = cookieExists(cookies, ADMIN_COOKIE);
  if (expected === "user") {
    assert.equal(hasUser, true, "User Portal cookie phải tồn tại.");
    assert.equal(hasAdmin, false, "User Portal không được có Admin cookie.");
  } else if (expected === "admin") {
    assert.equal(hasAdmin, true, "Admin Portal cookie phải tồn tại.");
    assert.equal(hasUser, false, "Admin Portal không được có User cookie.");
  } else {
    assert.equal(hasUser || hasAdmin, false, "Guest không được có cookie của hai portal.");
  }
}

async function loginUser(context, origin, account) {
  const page = await context.newPage();
  await page.goto(`${origin}/login`, { waitUntil: "domcontentloaded" });
  await page.locator('input[name="email"]').fill(account.email);
  await page.locator('input[name="password"]').fill(account.password);
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/overview", { timeout: 30_000 });
  return page;
}

async function loginAdmin(context, origin, account) {
  const page = await context.newPage();
  await page.goto(`${origin}/admin/login`, { waitUntil: "domcontentloaded" });
  await page.locator('input[name="email"]').fill(account.email);
  await page.locator('input[name="password"]').fill(account.password);
  await page.getByRole("button", { name: "Đăng nhập Admin", exact: true }).click();
  await page.waitForURL((url) => (url.pathname === "/admin" || url.pathname.startsWith("/admin/")) && url.pathname !== "/admin/login", { timeout: 30_000 });
  return page;
}

const outcomes = [];
const contexts = [];

async function step(name, fn) {
  try {
    await fn();
    outcomes.push({ name, ok: true });
    process.stdout.write(`PASS ${name}\n`);
  } catch (error) {
    outcomes.push({ name, ok: false });
    process.stderr.write(`FAIL ${name}: ${error instanceof Error ? error.message : String(error)}\n`);
  }
}

async function cleanupContexts() {
  for (const entry of contexts) {
    try {
      const cookies = await entry.context.cookies(entry.origin);
      const endpoint = entry.portal === "admin" || cookieExists(cookies, ADMIN_COOKIE)
        ? "/api/admin/auth/logout"
        : "/api/auth/logout";
      const logoutResponse = await entry.context.request.post(`${entry.origin}${endpoint}`, { timeout: 10_000 });
      if (!logoutResponse.ok()) throw new Error(`logout endpoint returned HTTP ${logoutResponse.status()}`);
      const remaining = await entry.context.cookies(entry.origin);
      if (cookieExists(remaining, USER_COOKIE) || cookieExists(remaining, ADMIN_COOKIE)) {
        throw new Error("portal cookie remains after logout response");
      }
    } catch {
      process.stderr.write(`WARNING Không xác nhận được logout cleanup cho context ${entry.label}; đóng browser context sẽ xóa cookie khỏi profile cục bộ.\n`);
    }
    await entry.context.close().catch(() => {});
  }
}

async function run() {
  const config = await loadConfiguration();
  const { origin, users, workspaceId, workspaceSlug, foreignWorkspaceId, foreignWorkspaceSlug } = config;
  const browser = await chromium.launch({ headless: true });

  try {
    // 1. Guest: không có portal session; private page/API phải từ chối.
    const guestContext = await browser.newContext();
    contexts.push({ context: guestContext, origin, portal: "guest", label: "guest" });
    await step("Guest không vào được User Workspace và hai auth-me APIs", async () => {
      const page = await guestContext.newPage();
      const response = await page.goto(`${origin}/workspace/${workspaceId}`, { waitUntil: "domcontentloaded" });
      assert.ok(response, "Không nhận được response từ protected Workspace route.");
      assert.equal(new URL(page.url()).pathname, "/login", "Guest phải được chuyển về User login.");
      assert.equal((await guestContext.request.get(`${origin}/api/auth/me`)).status(), 401);
      assert.equal((await guestContext.request.get(`${origin}/api/admin/auth/me`)).status(), 401);
      assertCookieIsolation(await guestContext.cookies(origin), "guest");
    });

    // 2. Owner / Member / Viewer: read-only workspace page and isolation.
    for (const key of ["owner", "member", "viewer"]) {
      const account = users[key];
      const context = await browser.newContext();
      contexts.push({ context, origin, portal: "user", label: key });
      const page = await loginUser(context, origin, account);

      await step(`${account.role}: User session riêng và Admin API bị từ chối`, async () => {
        const cookies = await context.cookies(origin);
        assertCookieIsolation(cookies, "user");
        const meResponse = await context.request.get(`${origin}/api/auth/me`);
        assert.equal(meResponse.status(), 200);
        assert.equal((await meResponse.json()).portal, "user");
        assert.equal((await context.request.get(`${origin}/api/admin/auth/me`)).status(), 401);
      });

      await step(`${account.role}: Workspace đúng role và kiểm soát Owner-only UI`, async () => {
        const response = await page.goto(`${origin}/workspace/${workspaceId}`, { waitUntil: "domcontentloaded" });
        assert.ok(response, "Không nhận được response từ Workspace.");
        assert.equal(response.status(), 200, "Tài khoản test phải là thành viên của Workspace chính.");
        const roleText = (await page.locator("#workspace-summary strong").first().innerText()).trim();
        assert.equal(roleText, account.role, `Role hiển thị phải là ${account.role}.`);
        const ownerSections = ["#workspace-settings", "#workspace-invitations", "#workspace-ownership", "#workspace-lifecycle"];
        for (const selector of ownerSections) {
          const count = await page.locator(selector).count();
          if (key === "owner") {
            assert.equal(count, 1, `Owner phải thấy ${selector}.`);
          } else {
            assert.equal(count, 0, `${account.role} không được thấy ${selector}.`);
          }
        }
      });

      await step(`${account.role}: Không đọc được Workspace ngoài membership`, async () => {
        const response = await page.goto(`${origin}/workspace/${foreignWorkspaceId}`, { waitUntil: "domcontentloaded" });
        assert.ok(response, "Không nhận được response từ foreign Workspace route.");
        assert.equal(response.status(), 404, "Workspace ngoài membership phải được che bằng 404.");
      });

      await step(`${account.role}: User session không được mở Admin Portal`, async () => {
        assert.equal((await context.request.get(`${origin}/api/admin/auth/me`)).status(), 401);
        await page.goto(`${origin}/admin`, { waitUntil: "domcontentloaded" });
        assert.equal(new URL(page.url()).pathname, "/admin/login");
        assertCookieIsolation(await context.cookies(origin), "user");
      });
    }

    // 3. Admin: its own cookie/API; User Portal stays unauthenticated.
    const adminContext = await browser.newContext();
    contexts.push({ context: adminContext, origin, portal: "admin", label: "admin" });
    const adminPage = await loginAdmin(adminContext, origin, users.admin);

    await step("Platform Admin: Admin session riêng và User API bị từ chối", async () => {
      assertCookieIsolation(await adminContext.cookies(origin), "admin");
      const meResponse = await adminContext.request.get(`${origin}/api/admin/auth/me`);
      assert.equal(meResponse.status(), 200);
      assert.equal((await meResponse.json()).portal, "admin");
      assert.equal((await adminContext.request.get(`${origin}/api/auth/me`)).status(), 401);
    });

    await step("Platform Admin: truy cập được Admin Overview và danh sách Workspace (read-only)", async () => {
      const overviewResponse = await adminPage.goto(`${origin}/admin`, { waitUntil: "domcontentloaded" });
      assert.ok(overviewResponse);
      assert.equal(overviewResponse.status(), 200);
      assert.equal(await adminPage.getByRole("heading", { name: "Quản trị nền tảng." }).count(), 1);

      const listResponse = await adminPage.goto(`${origin}/admin/workspaces?q=${encodeURIComponent(workspaceSlug)}&status=active`, { waitUntil: "domcontentloaded" });
      assert.ok(listResponse);
      assert.equal(listResponse.status(), 200);
      assert.equal(await adminPage.locator(`a[href="/admin/workspaces/${workspaceId}"]`).count(), 1, "Admin phải thấy Workspace chính trong danh sách toàn nền tảng.");
      const foreignResponse = await adminPage.goto(`${origin}/admin/workspaces?q=${encodeURIComponent(foreignWorkspaceSlug)}&status=active`, { waitUntil: "domcontentloaded" });
      assert.ok(foreignResponse);
      assert.equal(foreignResponse.status(), 200);
      assert.equal(await adminPage.locator(`a[href="/admin/workspaces/${foreignWorkspaceId}"]`).count(), 1, "Admin phải thấy Workspace không thuộc membership của các User test.");
      assertCookieIsolation(await adminContext.cookies(origin), "admin");
    });

    await step("Platform Admin: không dùng được User Portal session", async () => {
      await adminPage.goto(`${origin}/overview`, { waitUntil: "domcontentloaded" });
      assert.equal(new URL(adminPage.url()).pathname, "/login");
      assertCookieIsolation(await adminContext.cookies(origin), "admin");
    });

    // 4. Cross-portal credential checks use isolated temporary contexts.
    const userAsAdminContext = await browser.newContext();
    contexts.push({ context: userAsAdminContext, origin, portal: "admin", label: "member-as-admin" });
    await step("Member credentials bị từ chối tại Admin login API", async () => {
      const response = await userAsAdminContext.request.post(`${origin}/api/admin/auth/login`, {
        data: JSON.stringify({ email: users.member.email, password: users.member.password }),
        headers: { "Content-Type": "application/json" },
        timeout: 20_000,
      });
      assert.equal(response.status(), 403);
      assert.equal(cookieExists(await userAsAdminContext.cookies(origin), ADMIN_COOKIE), false);
    });

    const adminAsUserContext = await browser.newContext();
    contexts.push({ context: adminAsUserContext, origin, portal: "user", label: "admin-as-user" });
    await step("Platform Admin credentials bị từ chối tại User login API", async () => {
      const response = await adminAsUserContext.request.post(`${origin}/api/auth/login`, {
        data: JSON.stringify({ email: users.admin.email, password: users.admin.password }),
        headers: { "Content-Type": "application/json" },
        timeout: 20_000,
      });
      assert.equal(response.status(), 403);
      assert.equal(cookieExists(await adminAsUserContext.cookies(origin), USER_COOKIE), false);
    });

    const failed = outcomes.filter((item) => !item.ok);
    process.stdout.write(`\nPermission E2E: ${outcomes.length - failed.length} PASS, ${failed.length} FAIL.\n`);
    if (failed.length) process.exitCode = 1;
  } finally {
    await cleanupContexts();
    await browser.close();
  }
}

run().catch((error) => {
  process.stderr.write(`E2E STOPPED SAFELY: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
