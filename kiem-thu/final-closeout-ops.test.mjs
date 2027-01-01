import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const installerSourcePath = process.env.OBSIDIAN_FINAL_CLOSEOUT_INSTALLER_PATH?.trim() || "";
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");
const readInstaller = () => {
  if (!installerSourcePath) {
    throw new Error("Installer source is only available to this regression test during the one-pass installer run.");
  }
  return readFile(installerSourcePath, "utf8");
};
const installerSourceTestOptions = installerSourcePath
  ? {}
  : { skip: "installer source is temporary and is inspected during the one-pass installer run" };

test("Hosted migrations and current documentation match the verified 01/01/2027 checkpoint", async () => {
  const migrationDirectory = path.join(root, "supabase/migrations");
  const migrationFiles = (await readdir(migrationDirectory)).filter((name) => name.endsWith(".sql")).sort();
  const expectedMigrations = [
    "20261122131621_profiles_and_account_deletion_requests.sql",
    "20261122155346_backfill_existing_user_profiles.sql",
    "20261123163755_workspace_core.sql",
    "20261124162332_workspace_invitations.sql",
    "20261125130000_in_app_notifications.sql",
    "20261212120000_platform_admin_readonly_console.sql",
    "20261223120000_separate_admin_portal.sql",
    "20261223130000_deletion_email_confirmation.sql",
    "20261224102827_admin_system_notification_audit_atomic.sql",
    "20261224114431_admin_profiles_service_role_read.sql",
    "20261224124352_foreign_key_supporting_indexes.sql",
    "20261224124408_account_deletion_finalization.sql",
    "20261227063319_system_notification_read_markers_server_managed.sql",
    "20261228064651_account_deletion_atomic_claim.sql",
    "20261230002850_fix_account_deletion_claim_output_column_ambiguity.sql",
    "20261230100000_workspace_projects_tasks.sql",
    "20261231120000_projects_tasks_role_boundaries.sql",
    "20261231234246_projects_tasks_and_account_deletion_fk_indexes.sql",
  ];
  assert.deepEqual(migrationFiles, expectedMigrations, "The source migration inventory must contain the 18 reviewed migrations exactly once.");

  const indexMigration = await read("supabase/migrations/20261231234246_projects_tasks_and_account_deletion_fk_indexes.sql");
  const pgTap = await read("supabase/tests/projects_tasks_and_account_deletion_fk_indexes.test.sql");
  const roleBoundary = await read("supabase/migrations/20261231120000_projects_tasks_role_boundaries.sql");
  const deletionClaimFix = await read("supabase/migrations/20261230002850_fix_account_deletion_claim_output_column_ambiguity.sql");
  const db = await read("docs/DATABASE-MIGRATIONS.md");
  const security = await read("docs/SECURITY.md");
  const quality = await read("docs/QUALITY-AND-ACCEPTANCE.md");
  const aggregator = await read("kiem-thu/chay-toan-bo.test.mjs");
  const dbStart = db.indexOf("## 1. Trạng thái hiện tại — verified read-only 01/01/2027");
  const dbEnd = db.indexOf("## 2. Migration inventory", dbStart + 1);
  assert.ok(dbStart >= 0 && dbEnd > dbStart, "Current database checkpoint section must exist.");
  const currentDb = db.slice(dbStart, dbEnd);
  const securityStart = security.indexOf("## Supabase Hosted — verified read-only security review 01/01/2027");
  const securityEnd = security.indexOf("Historical Hosted checkpoints bên dưới", securityStart + 1);
  assert.ok(securityStart >= 0 && securityEnd > securityStart, "Current security checkpoint section must exist.");
  const currentSecurity = security.slice(securityStart, securityEnd);

  assert.match(currentDb, /18 migration source/);
  assert.match(currentDb, /18 migration đã áp dụng/);
  assert.match(currentDb, /18\/18 version và tên migration/);
  assert.match(currentDb, /20261231234246_projects_tasks_and_account_deletion_fk_indexes/);
  assert.doesNotMatch(currentDb, /pending Hosted|đang chờ review\/approval/i);
  assert.match(indexMigration, /CREATE INDEX IF NOT EXISTS account_deletion_requests_user_id_idx/);
  assert.match(indexMigration, /CREATE INDEX IF NOT EXISTS workspace_tasks_project_workspace_fk_idx/);
  assert.doesNotMatch(indexMigration, /\b(DROP|TRUNCATE|DELETE FROM|UPDATE|GRANT|REVOKE)\b/i);
  assert.match(pgTap, /SELECT plan\(8\)/);
  assert.match(roleBoundary, /update_workspace_task_progress/);
  assert.match(roleBoundary, /Only Workspace Owner/);
  assert.match(roleBoundary, /Members can create only self-assigned standard Tasks/);
  assert.match(deletionClaimFix, /CREATE OR REPLACE FUNCTION public\.claim_account_deletion_request/);
  assert.match(currentSecurity, /18\/18 source migrations/);
  assert.match(currentSecurity, /18\/18 public tables have RLS enabled/);
  assert.match(currentSecurity, /49 public SECURITY DEFINER functions/);
  assert.match(currentSecurity, /unindexed_foreign_keys/);
  assert.match(currentSecurity, /do not bulk-revoke EXECUTE/i);
  assert.match(quality, /GitHub Actions Quality #29/);
  assert.match(quality, /a47bcad40513b5d80b59688b70c0dd0e837da702/);
  assert.match(quality, /53060540955/);
  assert.match(quality, /dpl_Gs8aRo4xcU5dQU3BACySGRgEQt48/);
  assert.match(quality, /NOT RUN/);
  assert.equal((aggregator.match(/import "\.\/final-closeout-ops\.test\.mjs";/g) ?? []).length, 1);
  assert.equal((aggregator.match(/"final-closeout-ops\.test\.mjs"/g) ?? []).length, 1);
});


test("Hosted backup is pinned, remote-only, scope-limited, and protected from repository output", async () => {
  const backup = await read("scripts/Backup-Supabase-Hosted-Database.ps1");
  assert.match(backup, /\$ProjectRef -ne 'bgmyndhwlkglqrvfunsx'/);
  assert.ok(backup.includes("$version -notmatch '^3\\.'"));
  assert.match(backup, /--remote=\$ProjectRef/);
  assert.match(backup, /'roles\.sql'.*'--role-only'/s);
  assert.match(backup, /'schema\.sql'/);
  assert.match(backup, /'data\.sql'.*'--data-only'.*'--use-copy'/s);
  assert.doesNotMatch(backup, /auth-storage-schema-reference|schema=auth,storage/);
  assert.match(backup, /excludes managed schemas such as auth and storage/);
  assert.match(backup, /Backup OutputRoot must be outside the repository/);
  assert.match(backup, /\$outputRootComparable\.Equals\(\$projectRootComparable/);
  assert.doesNotMatch(backup, /password hashes, MFA material|session refresh tokens/);
  assert.match(backup, /icacls\.exe/);
  assert.match(backup, /SHA256SUMS\.txt/);
});

test("One-run closeout performs full validation, public GET/browser acceptance and static reports", async () => {
  const runner = await read("scripts/Run-Final-Closeout.ps1");
  assert.match(runner, /RUN-VALIDATION\.ps1/);
  assert.match(runner, /npm run test:production/);
  assert.match(runner, /security-entrypoint-audit\.mjs/);
  assert.match(runner, /rpc-callsite-audit\.mjs/);
  assert.match(runner, /security-definer-rpc-audit\.mjs/);
  assert.match(runner, /E2E_CONFIRM_DEDICATED_TEST_ACCOUNTS=YES/);
  assert.match(runner, /E2E_CONFIRM_HOSTED_AUTH_SIGNIN=YES/);
  assert.match(runner, /run-permission-matrix-e2e\.mjs/);
  assert.match(runner, /local production server \+ Hosted Auth sign-in/);
  assert.match(runner, /hasCompleteConfig/);
  assert.match(runner, /No Auth sign-in was attempted/);
});

test("Installer accepts exactly 14 source migrations in either filename-alignment state", installerSourceTestOptions, async () => {
  const installer = await readInstaller();
  assert.match(installer, /\$migrationCountBefore -ne 14/);
  assert.doesNotMatch(installer, /\$expectedMigrationCountBefore/);
  assert.match(installer, /Expected exactly 14 source migration files before closeout/);
  assert.match(installer, /migrationCountAfter -ne 14/);
  assert.match(installer, /security-entrypoint-audit\.test\.mjs/);
  assert.match(installer, /san-sang-phat-hanh\.test\.mjs/);
  assert.match(installer, /permission-matrix-e2e\.mjs/);
  assert.match(installer, /run-permission-matrix-e2e\.mjs/);
  assert.match(installer, /Release-acceptance tests refreshed to the 14-migration \/ 40-function closeout evidence/);
  assert.match(installer, /releaseOldAnchors\[3\]/);
  assert.match(installer, /releaseNewAnchors\[3\]/);
  assert.match(installer, /Unexpected test files still reference the earlier Account Deletion migration/);
  assert.match(installer, /Stale Account Deletion migration references remain in tests/);

  const oldName = "20261227161500_account_deletion_atomic_claim.sql";
  const hostedName = "20261228064651_account_deletion_atomic_claim.sql";
  const ordinary = Array.from({ length: 13 }, (_, i) => `20261201${String(i).padStart(4, "0")}_migration_${i}.sql`);
  const acceptedOld = [...ordinary, oldName];
  const acceptedHosted = [...ordinary, hostedName];
  const accepted = (names) => names.length === 14 && (names.includes(oldName) !== names.includes(hostedName));
  assert.equal(accepted(acceptedOld), true, "14 files with the earlier Account Deletion filename must be accepted");
  assert.equal(accepted(acceptedHosted), true, "14 files with the Hosted filename must be accepted");
  assert.equal(accepted(acceptedOld.slice(1)), false, "13 files must be rejected before changes");
  assert.equal(accepted([...acceptedOld, "20261229_extra.sql"]), false, "15 files must be rejected before changes");
  assert.equal(accepted([...ordinary, oldName, hostedName]), false, "both competing filenames must be rejected");
  assert.equal(accepted(ordinary), false, "missing Account Deletion migration must be rejected");
});

test("Installer is defensive, parses delivered PowerShell scripts and rolls back on failure", installerSourceTestOptions, async () => {
  const installer = await readInstaller();
  assert.match(installer, /Parser\]::ParseFile/);
  assert.match(installer, /\$null -ne \$parseErrors -and \$parseErrors\.Count -gt 0/);
  assert.match(installer, /BackupRoot must be outside the Git repository/);
  assert.match(installer, /ROLLBACK: restoring backed-up files/);
  assert.match(installer, /Full project validation failed|Consolidated final closeout failed/);
  assert.match(installer, /Neither the original nor Hosted-version Account Deletion migration file exists/);
  assert.match(installer, /migrationCountAfter -ne 14/);
  assert.match(installer, /OBSIDIAN_FINAL_CLOSEOUT_INSTALLER_PATH/);
  assert.match(installer, /\[Environment\]::SetEnvironmentVariable\(\$installerSourceEnvironmentName, \$MyInvocation\.MyCommand\.Path, 'Process'\)/);
  assert.ok(installer.includes("$readMarkerOldAssertion = 'assert.match(db, /20261227063319_system_notification_read_markers_server_managed/);'"));
  assert.ok(installer.includes("$readMarkerNewAssertion = 'assert.match(db, /\\|\\s*`20261227063319`\\s*\\|\\s*`system_notification_read_markers_server_managed`\\s*\\|/);'"));
  assert.match(installer, /Replace-Once \$releaseTestText \$readMarkerOldAssertion \$readMarkerNewAssertion/);
  assert.match(installer, /'kiem-thu\\san-sang-phat-hanh\.test\.mjs'/);
});

test("Permission-matrix runner boots a local production server, passes its dynamic origin and stops it", async () => {
  const fixture = await mkdtemp(path.join(tmpdir(), "obsidian-permission-runner-"));
  try {
    const runnerSource = await read("scripts/run-permission-matrix-e2e.mjs");
    const nextBin = path.join(fixture, "node_modules", "next", "dist", "bin", "next");
    const scriptsDir = path.join(fixture, "scripts");
    await mkdir(path.dirname(nextBin), { recursive: true });
    await mkdir(scriptsDir, { recursive: true });
    await writeFile(path.join(scriptsDir, "run-permission-matrix-e2e.mjs"), runnerSource, "utf8");
    await writeFile(nextBin, [
      'const { createServer } = require("node:http");',
      'const args = process.argv.slice(2);',
      'const port = Number(args[args.indexOf("--port") + 1]);',
      'const server = createServer((request, response) => { response.writeHead(200, { "content-type": "text/html" }); response.end("fixture login"); });',
      'server.listen(port, "localhost");',
      'process.on("SIGTERM", () => server.close(() => process.exit(0)));',
    ].join("\n"), "utf8");
    await writeFile(path.join(scriptsDir, "permission-matrix-e2e.mjs"), [
      'const origin = process.env.E2E_BASE_URL;',
      'if (!origin || new URL(origin).hostname !== "localhost") process.exit(2);',
      'const response = await fetch(`${origin}/login`);',
      'if (response.status !== 200) process.exit(3);',
      'console.log(`FIXTURE_E2E_ORIGIN=${origin}`);',
    ].join("\n"), "utf8");

    const child = spawn(process.execPath, [path.join(scriptsDir, "run-permission-matrix-e2e.mjs")], {
      cwd: fixture,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    child.stdout.on("data", (chunk) => { output += chunk.toString(); });
    child.stderr.on("data", (chunk) => { output += chunk.toString(); });
    const [code, signal] = await new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("close", (exitCode, exitSignal) => resolve([exitCode, exitSignal]));
    });
    assert.equal(code, 0, `Runner failed (signal=${signal}): ${output}`);
    const match = output.match(/FIXTURE_E2E_ORIGIN=(http:\/\/localhost:\d+)/);
    assert.ok(match, `Runner did not pass a dynamic localhost origin: ${output}`);
    await assert.rejects(fetch(`${match[1]}/login`), "Runner must stop its local server after the suite completes");
  } finally {
    await rm(fixture, { recursive: true, force: true });
  }
});

test("Permission-matrix runner stops the local production server when the suite fails", async () => {
  const fixture = await mkdtemp(path.join(tmpdir(), "obsidian-permission-runner-fail-"));
  try {
    const runnerSource = await read("scripts/run-permission-matrix-e2e.mjs");
    const nextBin = path.join(fixture, "node_modules", "next", "dist", "bin", "next");
    const scriptsDir = path.join(fixture, "scripts");
    await mkdir(path.dirname(nextBin), { recursive: true });
    await mkdir(scriptsDir, { recursive: true });
    await writeFile(path.join(scriptsDir, "run-permission-matrix-e2e.mjs"), runnerSource, "utf8");
    await writeFile(nextBin, [
      'const { createServer } = require("node:http");',
      'const args = process.argv.slice(2);',
      'const port = Number(args[args.indexOf("--port") + 1]);',
      'const server = createServer((request, response) => { response.writeHead(200); response.end("ready"); });',
      'server.listen(port, "localhost");',
      'process.on("SIGTERM", () => server.close(() => process.exit(0)));',
    ].join("\n"), "utf8");
    await writeFile(path.join(scriptsDir, "permission-matrix-e2e.mjs"), [
      'if (!process.env.E2E_BASE_URL || new URL(process.env.E2E_BASE_URL).hostname !== "localhost") process.exit(2);',
      'process.exit(7);',
    ].join("\n"), "utf8");

    const child = spawn(process.execPath, [path.join(scriptsDir, "run-permission-matrix-e2e.mjs")], {
      cwd: fixture,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    child.stdout.on("data", (chunk) => { output += chunk.toString(); });
    child.stderr.on("data", (chunk) => { output += chunk.toString(); });
    const [code] = await new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("close", (exitCode) => resolve([exitCode]));
    });
    assert.equal(code, 1, `A failed permission suite must fail the wrapper: ${output}`);
    assert.match(output, /Local production server stopped: http:\/\/localhost:\d+/);
    const match = output.match(/Local production build ready at (http:\/\/localhost:\d+)/);
    assert.ok(match, `Runner did not report the selected local origin: ${output}`);
    await assert.rejects(fetch(`${match[1]}/login`), "Runner must stop the local server even when the suite fails");
  } finally {
    await rm(fixture, { recursive: true, force: true });
  }
});

test("Hosted SQL review file contains SELECT statements only", async () => {
  const sql = await read("supabase/checks/final-closeout-read-only.sql");
  const withoutLineComments = sql.replace(/^\s*--.*$/gm, "");
  const statements = withoutLineComments.split(";").map((statement) => statement.trim()).filter(Boolean);
  assert.ok(statements.length >= 6, "Expected all read-only review queries to be present.");
  for (const statement of statements) {
    assert.match(statement, /^SELECT\b/i, `Non-SELECT statement found: ${statement.slice(0, 80)}`);
  }
});

test("Closeout documentation distinguishes prepared work from unexecuted operational tests", async () => {
  const runbook = await read("docs/FINAL-CLOSEOUT-RUNBOOK.md");
  const incident = await read("docs/INCIDENT-RESPONSE-TABLETOP.md");
  assert.match(runbook, /Status: NOT RUN/);
  assert.match(runbook, /do \*\*not\*\* preserve Auth users/);
  assert.match(runbook, /Leaked Password Protection/);
  assert.match(runbook, /LCP \/ INP \/ CLS/);
  assert.match(incident, /Prepared, not executed/);
  assert.match(incident, /do not change Production/);
});

test("Release-acceptance assertions track the current Hosted checkpoint without rewriting dated history", async () => {
  const releaseAcceptanceTest = await read("kiem-thu/san-sang-phat-hanh.test.mjs");
  const db = await read("docs/DATABASE-MIGRATIONS.md");
  const security = await read("docs/SECURITY.md");
  const currentDbStart = db.indexOf("## 1. Trạng thái hiện tại — verified read-only 01/01/2027");
  const currentDbEnd = db.indexOf("## 2. Migration inventory", currentDbStart + 1);
  const currentSecurityStart = security.indexOf("## Supabase Hosted — verified read-only security review 01/01/2027");
  const currentSecurityEnd = security.indexOf("Historical Hosted checkpoints bên dưới", currentSecurityStart + 1);
  assert.ok(currentDbStart >= 0 && currentDbEnd > currentDbStart);
  assert.ok(currentSecurityStart >= 0 && currentSecurityEnd > currentSecurityStart);
  const currentDb = db.slice(currentDbStart, currentDbEnd);
  const currentSecurity = security.slice(currentSecurityStart, currentSecurityEnd);

  assert.match(releaseAcceptanceTest, /18 migration đã áp dụng/);
  assert.match(releaseAcceptanceTest, /18\/18 version và tên migration/);
  assert.match(releaseAcceptanceTest, /49 public SECURITY DEFINER functions/);
  assert.match(currentDb, /18\/18 version và tên migration/);
  assert.match(currentSecurity, /49\/49 have `search_path = ''`/);
  assert.match(currentSecurity, /\*\*40\*\* are executable by `authenticated`/);
  assert.match(releaseAcceptanceTest, /do not bulk-revoke EXECUTE/i);
  assert.doesNotMatch(releaseAcceptanceTest, /15\/15 source migrations khớp Hosted history|48 public SECURITY DEFINER functions|48\/48/);
});


test("Installed PowerShell helper scripts and active installer use UTF-8 BOM for Windows PowerShell 5.1", async () => {
  const scripts = [
    { label: "scripts/Run-Final-Closeout.ps1", filePath: path.join(root, "scripts/Run-Final-Closeout.ps1") },
    { label: "scripts/Backup-Supabase-Hosted-Database.ps1", filePath: path.join(root, "scripts/Backup-Supabase-Hosted-Database.ps1") },
  ];
  if (installerSourcePath) {
    scripts.push({ label: "temporary Install-Final-Closeout.ps1", filePath: installerSourcePath });
  }
  for (const script of scripts) {
    const bytes = await readFile(script.filePath);
    assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf], `${script.label} must start with a UTF-8 BOM`);
    assert.doesNotMatch(bytes.toString("utf8"), /\uFFFD/, `${script.label} must not contain replacement characters`);
  }
});

test("Release acceptance checks the read-marker migration using its two inventory columns", async () => {
  const acceptanceTest = await read("kiem-thu/san-sang-phat-hanh.test.mjs");
  const db = await read("docs/DATABASE-MIGRATIONS.md");
  const readMarkerDbAssertions = acceptanceTest
    .split(/\r?\n/)
    .filter((line) => line.includes("assert.match(db,") && line.includes("20261227063319"));
  assert.equal(readMarkerDbAssertions.length, 1, "Expected exactly one database-inventory assertion for the read-marker migration.");
  assert.equal(
    readMarkerDbAssertions[0].trim(),
    'assert.match(db, /\\|\\s*`20261227063319`\\s*\\|\\s*`system_notification_read_markers_server_managed`\\s*\\|/);',
    "The migration assertion must check the timestamp and migration name in separate inventory columns.",
  );
  assert.doesNotMatch(readMarkerDbAssertions[0], /20261227063319_system_notification_read_markers_server_managed/);
  assert.match(db, /\|\s*`20261227063319`\s*\|\s*`system_notification_read_markers_server_managed`\s*\|/);
});
test("Batch 08 measures authenticated CSP, SMTP verify-only and lab vitals without destructive actions", async () => {
  const e2e = await read("scripts/permission-matrix-e2e.mjs");
  const runner = await read("scripts/Run-Closeout-Batch-08.ps1");
  const vitals = await read("scripts/public-web-vitals-lab.mjs");
  const runnerBytes = await readFile(path.join(root, "scripts/Run-Closeout-Batch-08.ps1"));
  assert.equal(runnerBytes.subarray(0, 3).toString("hex"), "efbbbf", "PowerShell 5.1 helper must use UTF-8 BOM");
  assert.match(e2e, /securitypolicyviolation/);
  assert.match(e2e, /exposeBinding\("__obsidianRecordCsp"/);
  assert.match(e2e, /AUTHENTICATED_CSP_SUMMARY/);
  assert.match(runner, /test-workspace-invitation-smtp\.mjs/);
  assert.match(runner, /--verify/);
  assert.doesNotMatch(runner, /test-workspace-invitation-smtp\.mjs[^\r\n]*--send/);
  assert.match(vitals, /LAB_ONLY_NOT_FIELD_CORE_WEB_VITALS/);
  assert.match(vitals, /vitals-probe@example\.invalid/);
  assert.doesNotMatch(vitals, /\.click\(\).*submit|form\.submit\(/);
});
