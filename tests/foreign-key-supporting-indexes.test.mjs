import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const migrationsDir = path.join(root, "supabase", "migrations");
const expected = [
  ["platform_admin_access_logs_admin_user_id_idx", "platform_admin_access_logs", "admin_user_id"],
  ["platform_admin_access_logs_workspace_id_idx", "platform_admin_access_logs", "workspace_id"],
  ["platform_admin_action_logs_actor_admin_id_idx", "platform_admin_action_logs", "actor_admin_id"],
  ["platform_admin_action_logs_target_user_id_idx", "platform_admin_action_logs", "target_user_id"],
  ["platform_admins_granted_by_idx", "platform_admins", "granted_by"],
  ["system_notification_reads_user_id_idx", "system_notification_reads", "user_id"],
  ["system_notifications_created_by_idx", "system_notifications", "created_by"],
  ["system_settings_updated_by_idx", "system_settings", "updated_by"],
  ["workspace_audit_logs_actor_user_id_idx", "workspace_audit_logs", "actor_user_id"],
  ["workspace_audit_logs_invitation_id_idx", "workspace_audit_logs", "invitation_id"],
  ["workspace_audit_logs_target_user_id_idx", "workspace_audit_logs", "target_user_id"],
  ["workspace_invitations_accepted_by_idx", "workspace_invitations", "accepted_by"],
  ["workspace_invitations_created_by_idx", "workspace_invitations", "created_by"],
  ["workspace_invitations_revoked_by_idx", "workspace_invitations", "revoked_by"],
  ["workspace_notification_events_actor_user_id_idx", "workspace_notification_events", "actor_user_id"],
  ["workspaces_archived_by_idx", "workspaces", "archived_by"],
  ["workspaces_created_by_idx", "workspaces", "created_by"],
];

test("V4 migration adds the 17 reviewed foreign-key supporting indexes only", async () => {
  const files = await readdir(migrationsDir);
  const matches = files.filter((name) => /^\d+_foreign_key_supporting_indexes\.sql$/.test(name));
  assert.equal(matches.length, 1, "phải có đúng một migration được tạo bằng Supabase CLI");
  const sql = await readFile(path.join(migrationsDir, matches[0]), "utf8");
  for (const [index, table, column] of expected) {
    const pattern = new RegExp(`CREATE INDEX IF NOT EXISTS ${index}\\s+ON public\\.${table}\\s*\\(${column}\\)\\s*;`, "i");
    assert.match(sql, pattern, `thiếu index ${index} trên ${table}.${column}`);
  }
  const indexNames = [...sql.matchAll(/CREATE INDEX IF NOT EXISTS ([a-z0-9_]+)/gi)].map((match) => match[1]);
  assert.equal(indexNames.length, 17);
  assert.equal(new Set(indexNames).size, 17, "tên index phải duy nhất");
  assert.doesNotMatch(sql, /\b(DROP|TRUNCATE|DELETE FROM|UPDATE public\.)\b/i, "migration không được xóa hoặc sửa dữ liệu");
});

test("V4 pgTAP test checks the expected index set", async () => {
  const sql = await readFile(path.join(root, "supabase", "tests", "foreign_key_supporting_indexes.test.sql"), "utf8");
  assert.match(sql, /^(?:\s*--[^\n]*\n)*\s*BEGIN\s*;/i);
  assert.match(sql, /ROLLBACK\s*;\s*$/i);
  assert.equal((sql.match(/SELECT ok\(/gi) ?? []).length, 17);
  assert.match(sql, /indisvalid AND i\.indisready/);
});

test("V4 includes a read-only SQL verification query for Hosted review", async () => {
  const sql = await readFile(path.join(root, "supabase", "checks", "foreign_key_supporting_indexes_readonly.sql"), "utf8");
  assert.match(sql, /WITH expected/);
  assert.equal((sql.match(/_idx'[,)]/g) ?? []).length >= 17, true);
  assert.doesNotMatch(sql, /\b(CREATE|DROP|ALTER|INSERT|UPDATE|DELETE|TRUNCATE)\b/i);
});
