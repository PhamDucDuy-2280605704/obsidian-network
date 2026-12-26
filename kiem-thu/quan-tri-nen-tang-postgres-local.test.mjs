
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);

const sqlPath = path.join(
  root,
  "supabase",
  "tests",
  "platform_admin_rls.sql"
);

const enabled = process.env.OBSIDIAN_PG_TEST_LOCAL === "1";

test(
  "Bộ test quyền Platform Admin trên Postgres Local thật",
  {
    skip: enabled
      ? false
      : "Đặt OBSIDIAN_PG_TEST_LOCAL=1 để chạy trên Supabase Local",
    timeout: 150_000,
  },
  () => {
    // ==========================================
    // 1. READ AND VALIDATE SQL TEST SOURCE
    // ==========================================

    const sql = readFileSync(sqlPath, "utf8");

    assert.match(
      sql,
      /^\s*(?:--[^\r\n]*\r?\n\s*)*BEGIN\s*;/i,
      "SQL test phải bắt đầu bằng transaction BEGIN"
    );

    assert.match(
      sql,
      /ROLLBACK\s*;\s*$/i,
      "SQL test phải kết thúc bằng ROLLBACK"
    );

    assert.doesNotMatch(
      sql,
      /^\s*COMMIT\s*;/im,
      "SQL test không được chứa COMMIT trực tiếp"
    );

    assert.ok(
      sql.includes("TẤT CẢ KHẲNG ĐỊNH ĐỀU ĐẠT"),
      "Không tìm thấy thông báo hoàn thành trong SQL test"
    );

    // ==========================================
    // 2. DISCOVER RUNNING SUPABASE LOCAL DB
    // ==========================================

    const containers = spawnSync(
      "docker",
      [
        "ps",
        "--filter",
        "name=supabase_db_",
        "--format",
        "{{.Names}}",
      ],
      {
        encoding: "utf8",
        timeout: 15_000,
      }
    );

    assert.ifError(containers.error);

    assert.equal(
      containers.status,
      0,
      `Không thể kiểm tra Docker containers:\n${containers.stderr ?? ""}`
    );

    const availableContainers = containers.stdout
      .split(/\r?\n/)
      .map((name) => name.trim())
      .filter((name) =>
        /^supabase_db_[a-zA-Z0-9_-]+$/.test(name)
      );

    const requestedContainer =
      process.env.OBSIDIAN_PG_TEST_CONTAINER?.trim();

    let container;

    if (requestedContainer) {
      assert.match(
        requestedContainer,
        /^supabase_db_[a-zA-Z0-9_-]+$/,
        "Tên container không hợp lệ"
      );

      assert.ok(
        availableContainers.includes(requestedContainer),
        `Không tìm thấy Supabase container: ${requestedContainer}`
      );

      container = requestedContainer;
    } else {
      assert.equal(
        availableContainers.length,
        1,
        [
          "Cần đúng một Supabase Local database container đang chạy.",
          `Tìm thấy: ${availableContainers.join(", ") || "không có"}.`,
          "Nếu chạy nhiều stack, hãy đặt OBSIDIAN_PG_TEST_CONTAINER.",
        ].join("\n")
      );

      container = availableContainers[0];
    }

    process.stdout.write(
      `Using local PostgreSQL container: ${container}\n`
    );

    // ==========================================
    // 3. EXECUTE SQL THROUGH DOCKER
    // ==========================================

    const result = spawnSync(
      "docker",
      [
        "exec",
        "-i",
        container,
        "psql",
        "-X",
        "-v",
        "ON_ERROR_STOP=1",
        "-U",
        "postgres",
        "-d",
        "postgres",
        "-f",
        "-",
      ],
      {
        cwd: root,
        input: sql,
        encoding: "utf8",
        timeout: 120_000,
        maxBuffer: 8 * 1024 * 1024,
      }
    );

    assert.ifError(result.error);

    const output = [
      result.stdout ?? "",
      result.stderr ?? "",
    ].join("\n");

    assert.equal(
      result.status,
      0,
      [
        "PostgreSQL Integration Test thất bại.",
        `Container: ${container}`,
        `Exit code: ${result.status}`,
        "Output cuối:",
        output.slice(-8_000),
      ].join("\n")
    );

    // ==========================================
    // 4. VERIFY SQL ASSERTIONS
    // ==========================================

    assert.match(
      output,
      /TẤT CẢ KHẲNG ĐỊNH ĐỀU ĐẠT/,
      "SQL chưa xác nhận hoàn thành toàn bộ kiểm thử"
    );

    assert.doesNotMatch(
      output,
      /\bFAIL\b/,
      "SQL test có assertion thất bại"
    );

    const passed = (output.match(/PASS:/g) ?? []).length;

    assert.ok(
      passed >= 90,
      `Số lượng assertion PASS không đủ: ${passed}`
    );

    process.stdout.write(
      `\nPostgreSQL assertions passed: ${passed}\n`
    );

    process.stdout.write(
      `PostgreSQL target: LOCAL (${container})\n`
    );

    process.stdout.write(
      "Transaction completed with ROLLBACK.\n"
    );
  }
);
