import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const suites = [
  "kiem-thu/loi-moi-workspace-postgres-local.test.mjs",
  "kiem-thu/quan-tri-nen-tang-postgres-local.test.mjs",
  "kiem-thu/thong-bao-quan-tri-postgres-local.test.mjs",
];

for (const suite of suites) {
  process.stdout.write(`\n===== Supabase Local PostgreSQL: ${suite} =====\n`);
  const result = spawnSync(process.execPath, ["--test", suite], {
    cwd: root,
    env: { ...process.env, OBSIDIAN_PG_TEST_LOCAL: "1" },
    stdio: "inherit",
    timeout: 150_000,
    windowsHide: true,
  });

  if (result.error) {
    process.stderr.write(`Could not start ${suite}: ${result.error.message}\n`);
    process.exit(1);
  }
  if (result.signal) {
    process.stderr.write(`${suite} terminated by signal ${result.signal}\n`);
    process.exit(1);
  }
  if (result.status !== 0) {
    process.stderr.write(`${suite} failed with exit code ${result.status}\n`);
    process.exit(result.status ?? 1);
  }
}
process.stdout.write("\nAll isolated Supabase Local PostgreSQL suites passed.\n");
