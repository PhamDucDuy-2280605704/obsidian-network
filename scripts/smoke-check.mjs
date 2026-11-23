import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const nextCli = require.resolve("next/dist/bin/next");
const port = Number(process.env.SMOKE_TEST_PORT ?? 3187);
const baseUrl = `http://127.0.0.1:${port}`;
const child = spawn(process.execPath, [nextCli, "start", "--hostname", "127.0.0.1", "--port", String(port)], {
  cwd: process.cwd(),
  env: { ...process.env, PORT: String(port) },
  stdio: "ignore",
  windowsHide: true,
});

async function waitForServer() {
  const deadline = Date.now() + 20_000;
  let lastError;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Next.js server exited early with code ${child.exitCode}. Run npm run build first.`);
    }
    try {
      const response = await fetch(baseUrl, { signal: AbortSignal.timeout(1_500) });
      if (response.ok) return;
      lastError = new Error(`Server returned HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await delay(350);
  }
  throw new Error(`Production server did not become ready: ${lastError?.message ?? "timeout"}`);
}

async function check(pathname, expectedStatus = 200) {
  const response = await fetch(new URL(pathname, baseUrl), { redirect: "manual" });
  if (response.status !== expectedStatus) {
    throw new Error(`${pathname}: expected HTTP ${expectedStatus}, received ${response.status}`);
  }
  const body = await response.text();
  if (expectedStatus === 200 && body.length < 100) {
    throw new Error(`${pathname}: response body is unexpectedly short`);
  }
  process.stdout.write(`PASS ${pathname} -> ${response.status}\n`);
}

function containsLoginRedirect(body) {
  const metaRefresh =
    /<meta\b[^>]*http-equiv=["']refresh["'][^>]*content=["'][^"']*url=\/login(?:[?&;"'])/i.test(body) ||
    /<meta\b[^>]*content=["'][^"']*url=\/login(?:[?&;"'])[^>]*http-equiv=["']refresh["']/i.test(body);

  const flightRedirect = /NEXT_REDIRECT;(?:push|replace);\/login(?:[?;"])/i.test(body);

  return metaRefresh || flightRedirect;
}

async function checkProtected(pathname) {
  const response = await fetch(new URL(pathname, baseUrl), { redirect: "manual" });

  if (response.status === 307 || response.status === 308) {
    const location = response.headers.get("location") ?? "";

    if (new URL(location, baseUrl).pathname !== "/login") {
      throw new Error(`${pathname}: unauthenticated redirect did not target /login`);
    }

    process.stdout.write(`PASS ${pathname} -> ${response.status} (/login)\n`);
    return;
  }

  if (response.status === 200) {
    const body = await response.text();

    if (body.length < 100) {
      throw new Error(`${pathname}: empty protected-route response`);
    }

    if (body.includes("Chưa cấu hình Supabase Local.")) {
      process.stdout.write(`PASS ${pathname} -> 200 (explicit Auth setup notice)\n`);
      return;
    }

    if (containsLoginRedirect(body)) {
      process.stdout.write(`PASS ${pathname} -> 200 (streamed redirect to /login)\n`);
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

try {
  await waitForServer();
  await check("/");
  await check("/login");
  await check("/register");
  await check("/forgot-password");
  await check("/reset-password");
  await check("/verify-email");
  await check("/privacy-policy");
  await check("/terms-of-use");
  await checkProtected("/dashboard");
  await checkProtected("/account/profile");
  await checkProtected("/account/deletion-request");
  await check("/not-a-real-route", 404);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
} finally {
  child.kill();
}
