import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sqlPath = path.join(root, "supabase", "tests", "workspace_invitations.test.sql");
const enabled = process.env.OBSIDIAN_PG_TEST_LOCAL === "1";

test(
  "Workspace invitation lifecycle on real Supabase Local PostgreSQL",
  {
    skip: enabled ? false : "Set OBSIDIAN_PG_TEST_LOCAL=1 to run against Supabase Local",
    timeout: 150_000,
  },
  () => {
    const sql = readFileSync(sqlPath, "utf8");

    assert.match(
      sql,
      /^\s*(?:--[^\r\n]*\r?\n\s*)*BEGIN\s*;/i,
      "SQL test must start with a transaction",
    );
    assert.match(sql, /ROLLBACK\s*;\s*$/i, "SQL test must finish with ROLLBACK");
    assert.doesNotMatch(sql, /^\s*COMMIT\s*;/im, "SQL test must never COMMIT fixture data");
    assert.match(
      sql,
      /Expired pending invitation cannot be accepted/,
      "SQL test must include the expired-invitation regression",
    );

    const containers = spawnSync(
      "docker",
      ["ps", "--filter", "name=supabase_db_", "--format", "{{.Names}}"],
      { encoding: "utf8", timeout: 15_000 },
    );
    assert.ifError(containers.error);
    assert.equal(
      containers.status,
      0,
      `Unable to inspect Docker containers:\n${containers.stderr ?? ""}`,
    );

    const available = containers.stdout
      .split(/\r?\n/)
      .map((value) => value.trim())
      .filter((value) => /^supabase_db_[a-zA-Z0-9_-]+$/.test(value));
    const requested = process.env.OBSIDIAN_PG_TEST_CONTAINER?.trim();
    let container;

    if (requested) {
      assert.match(requested, /^supabase_db_[a-zA-Z0-9_-]+$/, "Invalid Supabase container name");
      assert.ok(available.includes(requested), `Supabase Local container not found: ${requested}`);
      container = requested;
    } else {
      assert.equal(
        available.length,
        1,
        `Expected exactly one Supabase Local database container; found: ${available.join(", ") || "none"}. Set OBSIDIAN_PG_TEST_CONTAINER when multiple stacks are running.`,
      );
      container = available[0];
    }

    const result = spawnSync(
      "docker",
      ["exec", "-i", container, "psql", "-X", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres", "-f", "-"],
      {
        cwd: root,
        input: sql,
        encoding: "utf8",
        timeout: 120_000,
        maxBuffer: 8 * 1024 * 1024,
      },
    );
    assert.ifError(result.error);

    const output = `${result.stdout ?? ""}\n${result.stderr ?? ""}`;
    assert.equal(
      result.status,
      0,
      `Workspace invitation PostgreSQL integration test failed in ${container}:\n${output.slice(-8_000)}`,
    );
    assert.match(output, /^[ \t]*1\.\.\d+[ \t]*$/m, "pgTAP plan was not found in PostgreSQL output");

    const passed = (output.match(/^[ \t]*ok\s+\d+/gm) ?? []).length;
    assert.ok(passed >= 15, `Not enough pgTAP assertions passed: ${passed}`);
    assert.doesNotMatch(output, /^[ \t]*not ok\s+\d+/m, "At least one pgTAP assertion failed");

    process.stdout.write(`Workspace invitation PostgreSQL assertions passed: ${passed}\n`);
    process.stdout.write(`PostgreSQL target: LOCAL (${container})\n`);
    process.stdout.write("Fixture transaction completed with ROLLBACK.\n");
  },
);
