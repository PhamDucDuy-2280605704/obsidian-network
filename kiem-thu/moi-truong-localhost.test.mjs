import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const forbiddenHost = ["127", "0", "0", "1"].join(".");
const excludedDirectories = new Set([
  ".git", "node_modules", ".next", ".turbo", ".vercel", "coverage",
  "dist", "build", "out", "playwright-report", "test-results",
]);
const textExtensions = new Set([
  ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".json", ".md",
  ".toml", ".yaml", ".yml", ".ps1", ".psm1", ".sh", ".sql",
  ".css", ".scss", ".html", ".txt", ".example", ".env", ".conf",
  ".ini", ".xml", ".properties", ".bat", ".cmd",
]);

function collectTextFiles(directory, output = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory() && excludedDirectories.has(entry.name)) continue;
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      collectTextFiles(absolute, output);
      continue;
    }
    if (!entry.isFile()) continue;
    const relative = path.relative(root, absolute).replaceAll("\\", "/");

    // Runtime dotenv files are machine-specific and intentionally git-ignored.
    // They may point to a loopback endpoint or Hosted depending on the operator's
    // active target, so they must not be part of a repository-source host audit.
    // Keep the committed template in scope because it is shared project config.
    const isRuntimeDotEnv = entry.name.startsWith(".env") && entry.name !== ".env.example";
    if (isRuntimeDotEnv) continue;

    if (entry.name === ".env.example" || textExtensions.has(path.extname(entry.name).toLowerCase())) {
      output.push({ absolute, relative });
    }
  }
  return output;
}

test("runtime dotenv files are excluded while the committed environment template remains audited", () => {
  const files = collectTextFiles(root);
  const relativePaths = new Set(files.map((file) => file.relative));

  assert.ok(relativePaths.has(".env.example"), ".env.example must remain part of the source audit");
  for (const name of [".env", ".env.local", ".env.development.local", ".env.production.local", ".env.test.local", ".env.e2e.local"]) {
    assert.ok(!relativePaths.has(name), `${name} is runtime-only configuration and must not be scanned`);
  }
});

test("local development text/config files no longer contain the old loopback host", () => {
  const matches = [];
  for (const file of collectTextFiles(root)) {
    const content = readFileSync(file.absolute, "utf8");
    if (content.includes(forbiddenHost)) matches.push(file.relative);
  }
  assert.deepEqual(matches, [], `Found old loopback host in: ${matches.join(", ")}`);
});

test("Next dev and start scripts bind explicitly to localhost", () => {
  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  assert.match(pkg.scripts.dev, /next dev --hostname localhost/);
  assert.match(pkg.scripts.start, /next start --hostname localhost/);
});

test("local Supabase Auth uses localhost as Site URL and redirect allow-list", () => {
  const config = readFileSync(path.join(root, "supabase/config.toml"), "utf8");
  assert.match(config, /site_url\s*=\s*"http:\/\/localhost:3000"/);
  assert.match(config, /additional_redirect_urls\s*=\s*\[[^\]]*http:\/\/localhost:3000\/\*\*/s);
});

test("proxy canonicalizes local development requests to localhost", () => {
  const proxy = readFileSync(path.join(root, "src/proxy.ts"), "utf8");
  assert.match(proxy, /process\.env\.NODE_ENV !== "production"/);
  assert.match(proxy, /request\.nextUrl\.hostname !== "localhost"/);
  assert.match(proxy, /localUrl\.hostname = "localhost"/);
});

test("production smoke test probes localhost", () => {
  const smoke = readFileSync(path.join(root, "scripts/smoke-check.mjs"), "utf8");
  assert.match(smoke, /http:\/\/localhost:\$\{port\}/);
  assert.match(smoke, /"--hostname",\s*"localhost"/);
});
