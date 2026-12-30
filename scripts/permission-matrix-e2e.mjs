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

  const baseUrl = new URL(process.env.E2E_BASE_URL?.trim() || config.E2E_BASE_URL?.trim() || "http://localhost:3000");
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

const UI_VIEWPORTS = [320, 375, 768, 1024, 1440];

async function auditResponsiveAccessibility(page, label, keyboardFocus = false) {
  // Wait for Suspense/route loading shells to be replaced by the actual page.
  // In this app, AuthShell and AdminLoading can both contain a main landmark.
  await page.waitForFunction(() => {
    const isVisible = (element) => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden" && !element.closest('[hidden], [inert], [aria-hidden="true"]');
    };
    const headings = [...document.querySelectorAll("h1")].filter(isVisible);
    const loadingShellVisible = [...document.querySelectorAll(".admin-loading")].some(isVisible);
    if (loadingShellVisible) return false;
    if (headings.length !== 1) return false;
    return !/^Đang\s+(?:tải|kiểm tra|mở|chuẩn bị)/i.test((headings[0].textContent || "").trim());
  }, undefined, { timeout: 20_000 });

  const originalViewport = await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));

  try {
    if (keyboardFocus) {
      await page.keyboard.press("Tab");
      const focusState = await page.evaluate(() => {
        const element = document.activeElement;
        if (!(element instanceof HTMLElement) || element === document.body) return null;
        const style = getComputedStyle(element);
        const outlineVisible = style.outlineStyle !== "none" && Number.parseFloat(style.outlineWidth) >= 1;
        const shadowVisible = style.boxShadow !== "none";
        return {
          tag: element.tagName.toLowerCase(),
          name: (element.getAttribute("aria-label") || element.innerText || element.textContent || "").trim().slice(0, 80),
          visible: outlineVisible || shadowVisible,
        };
      });
      assert.ok(focusState?.visible, `${label}: phần tử nhận focus bằng bàn phím không có focus indicator nhìn thấy được.`);
    }

    for (const width of UI_VIEWPORTS) {
      await page.setViewportSize({ width, height: originalViewport.height });
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const semantics = await page.evaluate(() => {
        const isVisible = (element) => {
          const rect = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden" && !element.closest('[hidden], [inert], [aria-hidden="true"]');
        };
        const visibleElements = (selector) => [...document.querySelectorAll(selector)].filter(isVisible);
        const controls = visibleElements('a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="tab"]');
        const missingNames = controls.filter((element) => {
          const ariaName = element.getAttribute("aria-label") || element.getAttribute("aria-labelledby") || element.getAttribute("title");
          if (ariaName && ariaName.trim()) return false;
          if (["INPUT", "SELECT", "TEXTAREA"].includes(element.tagName)) {
            return !(element.labels && element.labels.length > 0);
          }
          return !(element.innerText || element.textContent || "").trim();
        }).map((element) => `${element.tagName.toLowerCase()}${element.getAttribute("type") ? `[type=${element.getAttribute("type")}]` : ""}`);
        const overflowingElements = [...document.body.querySelectorAll("*")]
          .filter((element) => {
            const rect = element.getBoundingClientRect();
            const style = getComputedStyle(element);
            return rect.width > 0 && (rect.right > window.innerWidth + 1 || rect.left < -1) && style.position !== "fixed";
          })
          .map((element) => {
            const rect = element.getBoundingClientRect();
            const classes = typeof element.className === "string" ? element.className.trim().split(/\s+/).filter(Boolean).slice(0, 3) : [];
            return {
              element: `${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ""}${classes.length ? `.${classes.join(".")}` : ""}`,
              left: Math.round(rect.left),
              right: Math.round(rect.right),
              width: Math.round(rect.width),
              scrollWidth: element.scrollWidth,
              clientWidth: element.clientWidth,
              overflowX: getComputedStyle(element).overflowX,
            };
          })
          .sort((a, b) => b.right - a.right)
          .slice(0, 8);
        return {
          mainCount: visibleElements("main, [role=main]").length,
          h1Count: visibleElements("h1").length,
          missingNames,
          imagesWithoutAlt: visibleElements("img:not([alt])").length,
          overflowingElements,
        };
      });
  
      assert.equal(semantics.mainCount, 1, `${label}: cần đúng một main landmark đang hiển thị, tìm thấy ${semantics.mainCount}.`);
      assert.equal(semantics.h1Count, 1, `${label}: cần đúng một heading H1 đang hiển thị, tìm thấy ${semantics.h1Count}.`);
      assert.deepEqual(semantics.missingNames, [], `${label}: có control/link không có accessible name: ${semantics.missingNames.join(", ")}.`);
      assert.equal(semantics.imagesWithoutAlt, 0, `${label}: có ảnh đang hiển thị thiếu thuộc tính alt.`);

      const dimensions = await page.evaluate(() => {
        const offenders = [...document.body.querySelectorAll("*")]
          .filter((element) => {
            const rect = element.getBoundingClientRect();
            const style = getComputedStyle(element);
            return rect.width > 0 && (rect.right > window.innerWidth + 1 || rect.left < -1) && style.position !== "fixed";
          })
          .map((element) => {
            const rect = element.getBoundingClientRect();
            const classes = typeof element.className === "string" ? element.className.trim().split(/\s+/).filter(Boolean).slice(0, 3) : [];
            return `${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ""}${classes.length ? `.${classes.join(".")}` : ""} [${Math.round(rect.left)}..${Math.round(rect.right)}px]`;
          })
          .slice(0, 8);
        return {
          viewport: window.innerWidth,
          document: document.documentElement.scrollWidth,
          body: document.body.scrollWidth,
          offenders,
        };
      });
      assert.ok(
        dimensions.document <= dimensions.viewport + 1 && dimensions.body <= dimensions.viewport + 1,
        `${label}: tràn ngang tại ${width}px (document=${dimensions.document}, body=${dimensions.body}, viewport=${dimensions.viewport}); phần tử vượt biên: ${dimensions.offenders.join("; ") || "không xác định được"}.`,
      );
    }

    uiAudits.push(label);
    process.stdout.write(`UI PASS ${label}: main/H1 visible, accessible names, image alt, focus${keyboardFocus ? " keyboard" : ""}, widths ${UI_VIEWPORTS.join("/")}px.\n`);
  } finally {
    await page.setViewportSize(originalViewport);
  }
}

const uiAudits = [];

const outcomes = [];
const contexts = [];

function isAuthenticatedPortalPath(portal, pathname) {
  if (portal === "admin") return pathname === "/admin" || pathname.startsWith("/admin/");
  return ["/overview", "/dashboard", "/workspace", "/workspaces", "/notifications", "/profile", "/account/"]
    .some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

async function installCspObserver(context, record) {
  record.cspEvents = [];
  record.cspPages = new Set();
  context.on("page", (page) => {
    page.on("framenavigated", (frame) => {
      if (frame !== page.mainFrame()) return;
      try {
        const parsed = new URL(frame.url());
        if (parsed.origin === record.origin && isAuthenticatedPortalPath(record.portal, parsed.pathname)) {
          record.cspPages.add(parsed.pathname);
        }
      } catch {
        // Ignore about:blank and non-origin frame URLs.
      }
    });
  });
  await context.exposeBinding("__obsidianRecordCsp", (_source, event) => {
    if (record.cspEvents.length >= 100 || typeof event.pathname !== "string" || !isAuthenticatedPortalPath(record.portal, event.pathname)) return;
    record.cspEvents.push({
      portal: record.portal,
      label: record.label,
      pathname: event.pathname.slice(0, 256),
      directive: typeof event.directive === "string" ? event.directive : "unknown",
      disposition: typeof event.disposition === "string" ? event.disposition : "unknown",
      blockedKind: typeof event.blockedKind === "string" ? event.blockedKind : "other",
    });
  });
  await context.addInitScript(() => {
    window.addEventListener("securitypolicyviolation", (event) => {
      const send = window.__obsidianRecordCsp;
      if (typeof send !== "function") return;
      let blockedKind = "other";
      if (["inline", "eval", "wasm-eval"].includes(event.blockedURI)) {
        blockedKind = event.blockedURI;
      } else if (event.blockedURI) {
        try { blockedKind = new URL(event.blockedURI).origin; } catch { blockedKind = "opaque"; }
      }
      void send({
        pathname: window.location.pathname,
        directive: event.effectiveDirective || "unknown",
        disposition: event.disposition || "unknown",
        blockedKind,
      });
    }, true);
  });
}

async function collectAuthenticatedCspEvents() {
  await new Promise((resolve) => setTimeout(resolve, 100));
  const authenticatedEntries = contexts.filter((item) => item.authenticated === true);
  const sampledPages = [];
  const events = [];
  for (const entry of authenticatedEntries) {
    for (const pathname of entry.cspPages) sampledPages.push({ portal: entry.portal, label: entry.label, pathname });
    events.push(...entry.cspEvents);
  }
  const byDirective = {};
  for (const event of events) byDirective[event.directive] = (byDirective[event.directive] || 0) + 1;
  const summary = {
    authenticatedContexts: authenticatedEntries.length,
    authenticatedPages: sampledPages.length,
    violations: events.length,
    byDirective,
    sampledPages,
    events,
  };
  process.stdout.write(`AUTHENTICATED_CSP_SUMMARY: ${JSON.stringify(summary)}\n`);
  if (sampledPages.length === 0) {
    process.stdout.write("REVIEW REQUIRED: No authenticated page navigations were captured by the CSP observer.\n");
  } else if (events.length === 0) {
    process.stdout.write(`PASS: Authenticated CSP Report-Only sample observed zero events across ${sampledPages.length} page navigations.\n`);
  } else {
    process.stdout.write(`REVIEW REQUIRED: Authenticated CSP Report-Only sample observed ${events.length} events; inspect directive/blocked origin before policy changes.\n`);
  }
  return summary;
}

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
    const guestRecord = { context: guestContext, origin, portal: "guest", label: "guest", authenticated: false };
    contexts.push(guestRecord);
    await installCspObserver(guestContext, guestRecord);
    await step("Guest không vào được User Workspace và hai auth-me APIs", async () => {
      const page = await guestContext.newPage();
      const response = await page.goto(`${origin}/workspace/${workspaceId}`, { waitUntil: "domcontentloaded" });
      assert.ok(response, "Không nhận được response từ protected Workspace route.");
      assert.equal(new URL(page.url()).pathname, "/login", "Guest phải được chuyển về User login.");
      assert.equal((await guestContext.request.get(`${origin}/api/auth/me`)).status(), 401);
      assert.equal((await guestContext.request.get(`${origin}/api/admin/auth/me`)).status(), 401);
      assertCookieIsolation(await guestContext.cookies(origin), "guest");
      const publicResponse = await page.goto(`${origin}/`, { waitUntil: "domcontentloaded" });
      assert.ok(publicResponse && publicResponse.status() === 200, "Public Home phải tải được cho Guest.");
      await auditResponsiveAccessibility(page, "Public Home", true);
      for (const route of ["/login", "/register", "/admin/login"]) {
        const authResponse = await page.goto(`${origin}${route}`, { waitUntil: "domcontentloaded" });
        assert.ok(authResponse && authResponse.status() === 200, `Không tải được ${route} để kiểm tra UI.`);
        await auditResponsiveAccessibility(page, `Public/Auth ${route}`);
      }
    });

    // 2. Owner / Member / Viewer: read-only workspace page and isolation.
    for (const key of ["owner", "member", "viewer"]) {
      const account = users[key];
      const context = await browser.newContext();
      const contextRecord = { context, origin, portal: "user", label: key, authenticated: false };
      contexts.push(contextRecord);
      await installCspObserver(context, contextRecord);
      const page = await loginUser(context, origin, account);
      contextRecord.authenticated = true;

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
        await auditResponsiveAccessibility(page, `${account.role} Workspace`, key === "owner");
        if (key === "owner") {
          for (const route of [
            "/overview",
            "/workspaces",
            "/notifications",
            "/notifications/preferences",
            "/profile",
            "/account/deletion-request", // GET-only; never submit the confirmation form.
          ]) {
            const response = await page.goto(`${origin}${route}`, { waitUntil: "domcontentloaded" });
            assert.ok(response && response.status() === 200, `Không tải được ${route} bằng User Portal.`);
            await auditResponsiveAccessibility(page, `User Portal ${route}`);
          }
          await page.goto(`${origin}/workspace/${workspaceId}`, { waitUntil: "domcontentloaded" });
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
    const adminContextRecord = { context: adminContext, origin, portal: "admin", label: "admin", authenticated: false };
    contexts.push(adminContextRecord);
    await installCspObserver(adminContext, adminContextRecord);
    const adminPage = await loginAdmin(adminContext, origin, users.admin);
    adminContextRecord.authenticated = true;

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
      await auditResponsiveAccessibility(adminPage, "Admin Overview", true);

      const listResponse = await adminPage.goto(`${origin}/admin/workspaces?q=${encodeURIComponent(workspaceSlug)}&status=active`, { waitUntil: "domcontentloaded" });
      assert.ok(listResponse);
      assert.equal(listResponse.status(), 200);
      assert.equal(await adminPage.locator(`a[href="/admin/workspaces/${workspaceId}"]`).count(), 1, "Admin phải thấy Workspace chính trong danh sách toàn nền tảng.");
      const foreignResponse = await adminPage.goto(`${origin}/admin/workspaces?q=${encodeURIComponent(foreignWorkspaceSlug)}&status=active`, { waitUntil: "domcontentloaded" });
      assert.ok(foreignResponse);
      assert.equal(foreignResponse.status(), 200);
      assert.equal(await adminPage.locator(`a[href="/admin/workspaces/${foreignWorkspaceId}"]`).count(), 1, "Admin phải thấy Workspace không thuộc membership của các User test.");
      await auditResponsiveAccessibility(adminPage, "Admin Workspace list");

      for (const route of [
        "/admin/users",
        "/admin/notifications",
        "/admin/settings",
        "/admin/logs",
        "/admin/audit",
        "/admin/access-log",
        "/admin/profile",
      ]) {
        const response = await adminPage.goto(`${origin}${route}`, { waitUntil: "domcontentloaded" });
        assert.ok(response && response.status() === 200, `Không tải được ${route} bằng Platform Admin.`);
        await auditResponsiveAccessibility(adminPage, `Admin ${route}`);
      }
      assertCookieIsolation(await adminContext.cookies(origin), "admin");
    });

    await step("Platform Admin: không dùng được User Portal session", async () => {
      await adminPage.goto(`${origin}/overview`, { waitUntil: "domcontentloaded" });
      assert.equal(new URL(adminPage.url()).pathname, "/login");
      assertCookieIsolation(await adminContext.cookies(origin), "admin");
    });

    // 4. Cross-portal credential checks use isolated temporary contexts.
    const userAsAdminContext = await browser.newContext();
    const userAsAdminRecord = { context: userAsAdminContext, origin, portal: "admin", label: "member-as-admin", authenticated: false };
    contexts.push(userAsAdminRecord);
    await installCspObserver(userAsAdminContext, userAsAdminRecord);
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
    const adminAsUserRecord = { context: adminAsUserContext, origin, portal: "user", label: "admin-as-user", authenticated: false };
    contexts.push(adminAsUserRecord);
    await installCspObserver(adminAsUserContext, adminAsUserRecord);
    await step("Platform Admin credentials bị từ chối tại User login API", async () => {
      const response = await adminAsUserContext.request.post(`${origin}/api/auth/login`, {
        data: JSON.stringify({ email: users.admin.email, password: users.admin.password }),
        headers: { "Content-Type": "application/json" },
        timeout: 20_000,
      });
      assert.equal(response.status(), 403);
      assert.equal(cookieExists(await adminAsUserContext.cookies(origin), USER_COOKIE), false);
    });

    await collectAuthenticatedCspEvents();
    process.stdout.write(`Responsive/accessibility smoke: ${uiAudits.length} pages x ${UI_VIEWPORTS.length} widths PASS.\n`);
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
