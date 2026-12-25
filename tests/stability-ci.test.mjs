import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("Site header uses Next Link for both home-page hash navigation menus", async () => {
  const source = await read("src/components/site/site-header.tsx");
  assert.match(source, /import Link from [\"']next\/link[\"']/);
  assert.equal((source.match(/<Link href=\{item\.href\} key=\{item\.href\}>/g) ?? []).length, 2);
  assert.equal((source.match(/<a href=\{item\.href\} key=\{item\.href\}>/g) ?? []).length, 0);
});

test("CI workflow runs tests, typecheck, lint, and high-severity audit", async () => {
  const workflow = await read(".github/workflows/quality.yml");
  for (const required of [
    "pull_request:",
    "branches: [master]",
    "node-version: 24",
    "run: npm ci",
    "run: npm test",
    "run: npm run typecheck",
    "run: npm run lint",
    "run: npm audit --audit-level=high",
  ]) {
    assert.ok(workflow.includes(required), `quality workflow missing: ${required}`);
  }
});

test("Dependabot checks npm and GitHub Actions weekly", async () => {
  const config = await read(".github/dependabot.yml");
  assert.match(config, /package-ecosystem: npm/);
  assert.match(config, /package-ecosystem: github-actions/);
  assert.equal((config.match(/interval: weekly/g) ?? []).length, 2);
});

test("Declared framework and React versions match the patched baseline", async () => {
  const pkg = JSON.parse(await read("package.json"));
  assert.equal(pkg.dependencies?.next, "16.5.3");
  assert.equal(pkg.dependencies?.react, "19.3.1");
  assert.equal(pkg.dependencies?.["react-dom"], "19.3.1");
  assert.equal(pkg.devDependencies?.["eslint-config-next"], "16.5.3");
});
