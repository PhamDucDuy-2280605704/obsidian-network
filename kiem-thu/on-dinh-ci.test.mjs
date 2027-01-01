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

test("CI workflow runs tests, typecheck, lint, audit, production build, and smoke", async () => {
  const workflow = await read(".github/workflows/quality.yml");
  for (const required of [
    "pull_request:",
    "branches: [master]",
    "actions/checkout@v7",
    "actions/setup-node@v7",
    "node-version: 24",
    "run: npm ci",
    "run: npm test",
    "run: npm run typecheck",
    "run: npm run lint",
    "run: npm audit --audit-level=moderate",
    "run: npm run build",
    "run: npm run test:smoke",
  ]) {
    assert.ok(workflow.includes(required), `quality workflow missing: ${required}`);
  }
});

test("Dependabot checks npm and GitHub Actions weekly and blocks unreviewed toolchain majors", async () => {
  const config = await read(".github/dependabot.yml");
  assert.match(config, /package-ecosystem: npm/);
  assert.match(config, /package-ecosystem: github-actions/);
  assert.equal((config.match(/interval: weekly/g) ?? []).length, 2);
  assert.match(config, /dependency-name: typescript[\s\S]*?version-update:semver-major/);
  assert.match(config, /dependency-name: "@types\/node"[\s\S]*?version-update:semver-major/);
});

test("Declared framework and React versions match the validated baseline", async () => {
  const pkg = JSON.parse(await read("package.json"));
  assert.equal(pkg.dependencies?.next, "16.5.3");
  assert.equal(pkg.dependencies?.react, "19.3.1");
  assert.equal(pkg.dependencies?.["react-dom"], "19.3.1");
  assert.equal(pkg.devDependencies?.["eslint-config-next"], "16.5.3");
  assert.equal(pkg.devDependencies?.typescript, "^5");
});


test("CI provisions an isolated local PostgreSQL stack and runs the integration suites sequentially", async () => {
  const pkg = JSON.parse(await read("package.json"));
  const workflow = await read(".github/workflows/quality.yml");
  const runner = await read("scripts/run-supabase-local-postgres-tests.mjs");

  assert.equal(pkg.scripts?.["test:postgres:local"], "node scripts/run-supabase-local-postgres-tests.mjs");
  assert.match(workflow, /supabase start --exclude gotrue,realtime,storage-api/);
  assert.match(workflow, /npm run test:postgres:local/);
  assert.match(workflow, /supabase stop --no-backup --project-id obsidian-network/);
  assert.match(workflow, /if: always\(\)/);
  assert.match(runner, /OBSIDIAN_PG_TEST_LOCAL: "1"/);
  assert.match(runner, /spawnSync\(process\.execPath/);
  assert.match(runner, /stdio: "inherit"/);
  assert.match(runner, /result\.status !== 0/);

  const suites = [
    "kiem-thu/loi-moi-workspace-postgres-local.test.mjs",
    "kiem-thu/quan-tri-nen-tang-postgres-local.test.mjs",
    "kiem-thu/thong-bao-quan-tri-postgres-local.test.mjs",
  ];
  let previous = -1;
  for (const suite of suites) {
    const next = runner.indexOf(`"${suite}"`);
    assert.ok(next > previous, `PostgreSQL suites must be serialized in this order: ${suite}`);
    previous = next;
  }
});


test("PostgreSQL integration fixtures enable pgTAP only inside rollback transactions", async () => {
  const files = [
    "supabase/tests/workspace_invitations.test.sql",
    "supabase/tests/platform_admin_rls.sql",
    "supabase/tests/admin_system_notification_audit_atomic.test.sql",
  ];
  for (const relative of files) {
    const sql = await read(relative);
    assert.match(sql, /BEGIN;\s*CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;\s*SET LOCAL search_path TO extensions, public, auth;/i);
    assert.match(sql, /ROLLBACK;\s*$/i);
    assert.doesNotMatch(sql, /^\s*COMMIT\s*;/im);
  }
});
