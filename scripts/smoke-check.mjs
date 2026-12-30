
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { createRequire } from "node:module";
import { assertGlobalSecurityHeaders, assertInvitationPrivacyHeaders } from "./lib/security-smoke-headers.mjs";

const require = createRequire(import.meta.url);
const nextCli = require.resolve("next/dist/bin/next");

const port = Number(process.env.SMOKE_TEST_PORT ?? 3187);
const baseUrl = `http://localhost:${port}`;

const child = spawn(
  process.execPath,
  [
    nextCli,
    "start",
    "--hostname",
    "localhost",
    "--port",
    String(port),
  ],
  {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(port),
    },
    stdio: "ignore",
    windowsHide: true,
  }
);

async function waitForServer() {
  const deadline = Date.now() + 20_000;
  let lastError;

  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(
        `Next.js server exited early with code ${child.exitCode}. Run npm run build first.`
      );
    }

    try {
      const response = await fetch(baseUrl, {
        signal: AbortSignal.timeout(1_500),
      });

      if (response.ok) return;

      lastError = new Error(
        `Server returned HTTP ${response.status}`
      );
    } catch (error) {
      lastError = error;
    }

    await delay(350);
  }

  throw new Error(
    `Production server did not become ready: ${
      lastError?.message ?? "timeout"
    }`
  );
}

async function check(pathname, expectedStatus = 200) {
  const response = await fetch(new URL(pathname, baseUrl), {
    redirect: "manual",
  });

  if (response.status !== expectedStatus) {
    throw new Error(
      `${pathname}: expected HTTP ${expectedStatus}, received ${response.status}`
    );
  }

  const body = await response.text();

  if (expectedStatus === 200 && body.length < 100) {
    throw new Error(
      `${pathname}: response body is unexpectedly short`
    );
  }

  process.stdout.write(
    `PASS ${pathname} -> ${response.status}\n`
  );
}

/**
 * Kiểm tra URL cũ chuyển đến URL chuẩn.
 *
 * Ví dụ:
 * /dashboard -> /overview
 * /account/profile -> /profile
 */
async function checkCanonicalRedirect(pathname, expectedPath) {
  const response = await fetch(new URL(pathname, baseUrl), {
    redirect: "manual",
  });

  const location = response.headers.get("location");

  if (response.status !== 308 || !location) {
    throw new Error(
      `${pathname}: expected HTTP 308 redirect to ${expectedPath}, ` +
      `received HTTP ${response.status} (${location ?? "no location"})`
    );
  }

  const destination = new URL(location, baseUrl);

  if (
    destination.origin !== new URL(baseUrl).origin ||
    destination.pathname !== expectedPath
  ) {
    throw new Error(
      `${pathname}: expected redirect to ${expectedPath}, ` +
      `received ${destination.href}`
    );
  }

  process.stdout.write(
    `PASS ${pathname} -> 308 (${expectedPath})\n`
  );
}

function containsLoginRedirect(body) {
  const metaRefresh =
    /<meta\b[^>]*http-equiv=["']refresh["'][^>]*content=["'][^"']*url=\/login(?:[?&;"'])/i.test(body) ||
    /<meta\b[^>]*content=["'][^"']*url=\/login(?:[?&;"'])[^>]*http-equiv=["']refresh["']/i.test(body);

  const flightRedirect =
    /NEXT_REDIRECT;(?:push|replace);\/login(?:[?;"])/i.test(body);

  return metaRefresh || flightRedirect;
}

/**
 * Kiểm tra route User cần đăng nhập.
 *
 * Chấp nhận:
 * - HTTP 307/308 chuyển về /login.
 * - HTTP 200 có thông báo Supabase setup.
 * - HTTP 200 chứa streamed redirect của Next.js.
 */
async function checkProtected(pathname) {
  const response = await fetch(new URL(pathname, baseUrl), {
    redirect: "manual",
  });

  if (response.status === 307 || response.status === 308) {
    const location = response.headers.get("location") ?? "";

    if (
      new URL(location, baseUrl).pathname !== "/login"
    ) {
      throw new Error(
        `${pathname}: unauthenticated redirect did not target /login. ` +
        `Received: ${location || "no location"}`
      );
    }

    process.stdout.write(
      `PASS ${pathname} -> ${response.status} (/login)\n`
    );

    return;
  }

  if (response.status === 200) {
    const body = await response.text();

    if (body.length < 100) {
      throw new Error(
        `${pathname}: empty protected-route response`
      );
    }

    if (
      body.includes("Chưa cấu hình Supabase.") ||
      body.includes("Chưa cấu hình Supabase Local.") ||
      body.includes("ChÆ°a cáº¥u hÃ¬nh Supabase Local.")
    ) {
      process.stdout.write(
        `PASS ${pathname} -> 200 (explicit Auth setup notice)\n`
      );

      return;
    }

    if (containsLoginRedirect(body)) {
      process.stdout.write(
        `PASS ${pathname} -> 200 (streamed redirect to /login)\n`
      );

      return;
    }

    throw new Error(
      `${pathname}: HTTP 200 did not contain the Supabase setup notice or a streamed /login redirect`
    );
  }

  throw new Error(
    `${pathname}: expected setup notice or login redirect, received HTTP ${response.status}`
  );
}

async function checkSecurityHeaders() {
  const response = await fetch(baseUrl, { redirect: "manual" });
  assertGlobalSecurityHeaders(response);
  process.stdout.write("PASS global security headers and CSP Report-Only directives\n");
}

async function checkInvitationPrivacyHeaders() {
  const response = await fetch(new URL("/workspace-invitations/accept", baseUrl), {
    redirect: "manual",
  });
  assertInvitationPrivacyHeaders(response);
  process.stdout.write("PASS invitation accept privacy/cache/index headers\n");
}
try {
  await waitForServer();
  await checkSecurityHeaders();
  await checkInvitationPrivacyHeaders();

  // ==========================================
  // 1. PUBLIC ROUTES
  // ==========================================

  await check("/");
  await check("/login");
  await check("/register");
  await check("/forgot-password");
  await check("/reset-password");
  await check("/verify-email");
  await check("/privacy-policy");
  await check("/terms-of-use");

  // ==========================================
  // 2. LEGACY URL REDIRECTS
  // ==========================================

  await checkCanonicalRedirect(
    "/dashboard",
    "/overview"
  );

  await checkCanonicalRedirect(
    "/account/profile",
    "/profile"
  );

  // ==========================================
  // 3. USER PROTECTED ROUTES
  // ==========================================

  await checkProtected("/overview");
  await checkProtected("/profile");
  await checkProtected("/workspace");
  await checkProtected("/notifications");
  await checkProtected("/account/deletion-request");

  // ==========================================
  // 4. 404 HANDLING
  // ==========================================

  await check("/not-a-real-route", 404);

  process.stdout.write(
    "\n========================================\n"
  );

  process.stdout.write(
    "ALL SMOKE CHECKS PASSED SUCCESSFULLY\n"
  );

  process.stdout.write(
    "========================================\n"
  );

} catch (error) {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`
  );

  process.exitCode = 1;

} finally {
  child.kill();
}
