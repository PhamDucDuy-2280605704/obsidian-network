import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const nextCli = require.resolve("next/dist/bin/next");
const port = Number(process.env.MODULE4_SMOKE_TEST_PORT ?? 3188);
if (!Number.isInteger(port) || port < 1024 || port > 65535) {
  throw new Error("MODULE4_SMOKE_TEST_PORT must be a valid TCP port.");
}
const baseUrl = `http://127.0.0.1:${port}`;
const child = spawn(
  process.execPath,
  [nextCli, "start", "--hostname", "127.0.0.1", "--port", String(port)],
  {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(port) },
    stdio: "ignore",
    windowsHide: true,
  },
);

async function waitForServer() {
  const deadline = Date.now() + 20_000;
  let lastError;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Next.js server exited early with code ${child.exitCode}. Build must pass first.`);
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

function containsLoginRedirect(body) {
  return (
    /<meta\b[^>]*http-equiv=["']refresh["'][^>]*content=["'][^"']*url=\/login(?:[?&;"'])/i.test(body) ||
    /<meta\b[^>]*content=["'][^"']*url=\/login(?:[?&;"'])[^>]*http-equiv=["']/i.test(body) ||
    /NEXT_REDIRECT;(?:push|replace);\/login(?:[?;"])/i.test(body)
  );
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
    if (body.length < 100) throw new Error(`${pathname}: protected response is unexpectedly empty`);
    if (body.includes("Chưa cấu hình Supabase Local.") || containsLoginRedirect(body)) {
      process.stdout.write(`PASS ${pathname} -> 200 (setup notice or streamed login redirect)\n`);
      return;
    }
  }
  throw new Error(`${pathname}: expected login redirect/setup notice; received HTTP ${response.status}`);
}

async function checkInvitationSecurityHeaders() {
  const token = "A".repeat(43);
  const response = await fetch(new URL(`/workspace-invitations/accept?token=${token}`, baseUrl), { redirect: "manual" });
  if (response.status !== 200) throw new Error(`Invitation page expected HTTP 200, received ${response.status}`);
  for (const [header, expected] of [
    ["referrer-policy", "no-referrer"],
    ["cache-control", "private, no-store, max-age=0"],
  ]) {
    const actual = response.headers.get(header) ?? "";
    if (!actual.toLowerCase().includes(expected)) {
      throw new Error(`Invitation page missing ${header}: expected to include ${expected}, got ${actual}`);
    }
  }
  const robots = response.headers.get("x-robots-tag") ?? "";
  if (!/noindex/i.test(robots) || !/nofollow/i.test(robots)) {
    throw new Error(`Invitation page missing noindex/nofollow X-Robots-Tag; received ${robots}`);
  }
  const body = await response.text();
  if (body.length < 100) throw new Error("Invitation page response is unexpectedly empty");
  process.stdout.write("PASS /workspace-invitations/accept -> privacy/cache/robots headers\n");
}

try {
  await waitForServer();
  await checkProtected("/workspaces");
  await checkProtected("/workspaces/00000000-0000-4000-8000-000000000001");
  await checkInvitationSecurityHeaders();
  process.stdout.write("ALL MODULE 4 ROUTE SMOKE CHECKS PASSED\n");
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
} finally {
  child.kill();
}
