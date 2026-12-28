import { spawn } from "node:child_process";
import { access } from "node:fs/promises";
import { createServer } from "node:net";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const ROOT = process.cwd();
const NEXT_CLI = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
const E2E_SUITE = path.join(ROOT, "scripts", "permission-matrix-e2e.mjs");
const STARTUP_TIMEOUT_MS = 60_000;
const OUTPUT_TAIL_LIMIT = 8_000;

function appendTail(current, chunk) {
  const next = current + chunk.toString();
  return next.length > OUTPUT_TAIL_LIMIT ? next.slice(-OUTPUT_TAIL_LIMIT) : next;
}

async function findAvailableLocalPort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "localhost", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    await new Promise((resolve) => server.close(resolve));
    throw new Error("Could not reserve an ephemeral localhost TCP port.");
  }
  const { port } = address;
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

function spawnWithTail(command, args, options) {
  const child = spawn(command, args, options);
  let output = "";
  child.stdout?.on("data", (chunk) => { output = appendTail(output, chunk); });
  child.stderr?.on("data", (chunk) => { output = appendTail(output, chunk); });
  return { child, getOutput: () => output };
}

async function waitForChildClose(child, timeoutMs = 5_000) {
  if (child.exitCode !== null || child.signalCode !== null) return true;
  return await new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.removeListener("close", onClose);
      resolve(value);
    };
    const onClose = () => finish(true);
    const timer = setTimeout(() => finish(false), timeoutMs);
    child.once("close", onClose);
    if (child.exitCode !== null || child.signalCode !== null) finish(true);
  });
}

async function stopChild(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  child.kill("SIGTERM");
  if (await waitForChildClose(child, 5_000)) return;
  child.kill("SIGKILL");
  await waitForChildClose(child, 5_000);
}

async function waitForHttpReady(child, origin, getOutput) {
  const deadline = Date.now() + STARTUP_TIMEOUT_MS;
  let lastStatus = "no HTTP response";
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`Local Next.js production server exited before readiness.\n${getOutput()}`);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2_000);
    try {
      const response = await fetch(`${origin}/login`, { redirect: "manual", signal: controller.signal });
      lastStatus = `HTTP ${response.status}`;
      if (response.status === 200) {
        await response.body?.cancel().catch(() => {});
        await delay(250);
        if (child.exitCode === null && child.signalCode === null) return;
      }
    } catch (error) {
      lastStatus = error instanceof Error ? error.message : String(error);
    } finally {
      clearTimeout(timer);
    }
    await delay(400);
  }
  throw new Error(`Local Next.js production server did not become ready within ${STARTUP_TIMEOUT_MS}ms (${lastStatus}).\n${getOutput()}`);
}

async function runPermissionSuite(origin) {
  const { child, getOutput } = spawnWithTail(
    process.execPath,
    [E2E_SUITE],
    {
      cwd: ROOT,
      env: { ...process.env, E2E_BASE_URL: origin },
      stdio: ["ignore", "inherit", "inherit"],
    },
  );
  const exitCode = await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code) => resolve(code ?? 1));
  });
  if (exitCode !== 0) {
    throw new Error(`Authenticated permission matrix exited with code ${exitCode}. ${getOutput()}`);
  }
}

async function main() {
  await access(NEXT_CLI);
  await access(E2E_SUITE);

  let serverProcess;
  let origin;
  try {
    let startupError;
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      const port = await findAvailableLocalPort();
      origin = `http://localhost:${port}`;
      const started = spawnWithTail(
        process.execPath,
        [NEXT_CLI, "start", "--hostname", "localhost", "--port", String(port)],
        { cwd: ROOT, env: process.env, stdio: ["ignore", "pipe", "pipe"] },
      );
      serverProcess = started.child;
      try {
        await waitForHttpReady(serverProcess, origin, started.getOutput);
        startupError = undefined;
        break;
      } catch (error) {
        startupError = error;
        await stopChild(serverProcess);
        serverProcess = undefined;
      }
    }
    if (!serverProcess || startupError) {
      throw startupError ?? new Error("Could not start the local Next.js production server.");
    }

    process.stdout.write(`Local production build ready at ${origin}; running read-only authenticated permission matrix against Supabase Hosted.\n`);
    await runPermissionSuite(origin);
    process.stdout.write("PASS: Authenticated permission matrix.\n");
  } finally {
    await stopChild(serverProcess);
    if (origin) process.stdout.write(`Local production server stopped: ${origin}\n`);
  }
}

main().catch((error) => {
  process.stderr.write(`Permission-matrix runner failed safely: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
