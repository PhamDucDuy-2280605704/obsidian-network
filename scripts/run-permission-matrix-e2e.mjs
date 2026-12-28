import { spawn } from "node:child_process";
import { access } from "node:fs/promises";
import { createServer } from "node:net";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const root = process.cwd();
const nextCli = path.join(root, "node_modules", "next", "dist", "bin", "next");
const suite = path.join(root, "scripts", "permission-matrix-e2e.mjs");

async function availablePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "localhost", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Could not allocate a localhost port.");
  const port = address.port;
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

async function stop(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  child.kill("SIGTERM");
  await Promise.race([
    new Promise((resolve) => child.once("close", resolve)),
    delay(5000),
  ]);
  if (child.exitCode === null && child.signalCode === null) {
    child.kill("SIGKILL");
    await new Promise((resolve) => child.once("close", resolve));
  }
}

async function waitReady(child, origin) {
  const until = Date.now() + 60_000;
  while (Date.now() < until) {
    if (child.exitCode !== null || child.signalCode !== null) throw new Error("Next.js production server exited before readiness.");
    try {
      const response = await fetch(`${origin}/login`, { redirect: "manual" });
      if (response.status === 200) return;
      await response.body?.cancel();
    } catch {}
    await delay(400);
  }
  throw new Error("Next.js production server did not become ready within 60 seconds.");
}

async function main() {
  await access(nextCli);
  await access(suite);
  const port = await availablePort();
  const origin = `http://localhost:${port}`;
  let server;
  try {
    server = spawn(process.execPath, [nextCli, "start", "--hostname", "localhost", "--port", String(port)], {
      cwd: root, env: process.env, stdio: ["ignore", "inherit", "inherit"],
    });
    await waitReady(server, origin);
    process.stdout.write(`Local production server ready: ${origin}\n`);
    const child = spawn(process.execPath, [suite], {
      cwd: root,
      env: { ...process.env, E2E_BASE_URL: origin },
      stdio: "inherit",
    });
    const code = await new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("close", (value) => resolve(value ?? 1));
    });
    if (code !== 0) throw new Error(`Authenticated permission matrix failed (exit code ${code}).`);
    process.stdout.write("PASS: Authenticated permission matrix.\n");
  } finally {
    await stop(server);
    if (server) process.stdout.write(`Local production server stopped: ${origin}\n`);
  }
}

main().catch((error) => {
  process.stderr.write(`Permission-matrix runner failed safely: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
