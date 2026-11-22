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

try {
  await waitForServer();
  await check("/");
  await check("/login");
  await check("/register");
  await check("/privacy-policy");
  await check("/terms-of-use");
  await check("/not-a-real-route", 404);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
} finally {
  child.kill();
}
