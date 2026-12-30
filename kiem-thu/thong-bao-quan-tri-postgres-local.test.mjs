import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sqlPath = path.join(root, "supabase", "tests", "admin_system_notification_audit_atomic.test.sql");
const enabled = process.env.OBSIDIAN_PG_TEST_LOCAL === "1";

test(
  "Admin system-notification atomic RPCs on real Supabase Local PostgreSQL",
  {
    skip: enabled ? false : "Đặt OBSIDIAN_PG_TEST_LOCAL=1 để chạy trên Supabase Local",
    timeout: 150_000,
  },
  () => {
    const sql = readFileSync(sqlPath, "utf8");
    assert.match(sql, /^\s*(?:--[^\r\n]*\r?\n\s*)*BEGIN\s*;/i, "SQL test phải bắt đầu bằng BEGIN");
    assert.match(sql, /ROLLBACK\s*;\s*$/i, "SQL test phải kết thúc bằng ROLLBACK");
    assert.doesNotMatch(sql, /^\s*COMMIT\s*;/im, "SQL test không được COMMIT");

    const containers = spawnSync(
      "docker",
      ["ps", "--filter", "name=supabase_db_", "--format", "{{.Names}}"],
      { encoding: "utf8", timeout: 15_000 },
    );
    assert.ifError(containers.error);
    assert.equal(containers.status, 0, `Không thể kiểm tra Docker containers:\n${containers.stderr ?? ""}`);

    const available = containers.stdout
      .split(/\r?\n/)
      .map((value) => value.trim())
      .filter((value) => /^supabase_db_[a-zA-Z0-9_-]+$/.test(value));
    const requested = process.env.OBSIDIAN_PG_TEST_CONTAINER?.trim();
    let container;
    if (requested) {
      assert.match(requested, /^supabase_db_[a-zA-Z0-9_-]+$/, "Tên container không hợp lệ");
      assert.ok(available.includes(requested), `Không tìm thấy Supabase container: ${requested}`);
      container = requested;
    } else {
      assert.equal(
        available.length,
        1,
        `Cần đúng một Supabase Local DB container. Tìm thấy: ${available.join(", ") || "không có"}. Đặt OBSIDIAN_PG_TEST_CONTAINER nếu chạy nhiều stack.`,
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
    assert.equal(result.status, 0, `PostgreSQL integration test thất bại:\n${output.slice(-8_000)}`);
    assert.match(output, /^[ \t]*1\.\.\d+[ \t]*$/m, "Không tìm thấy pgTAP test plan");
    const passed = (output.match(/^[ \t]*ok\s+\d+/gm) ?? []).length;
    assert.ok(passed >= 10, `Số assertion pgTAP PASS không đủ: ${passed}`);
    assert.doesNotMatch(output, /^[ \t]*not ok\s+\d+/m, "Có assertion pgTAP thất bại");

    process.stdout.write(`PostgreSQL assertions passed: ${passed}\n`);
    process.stdout.write(`PostgreSQL target: LOCAL (${container})\n`);
    process.stdout.write("Transaction completed with ROLLBACK.\n");
  },
);
