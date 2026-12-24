import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";

const migrationsDir = new URL("../supabase/migrations/", import.meta.url);
const migrationFiles = readdirSync(migrationsDir)
  .filter((name) => name.endsWith("_account_deletion_finalization.sql"));

assert.equal(migrationFiles.length, 1, "Expected exactly one generated account deletion finalization migration");
const migration = readFileSync(new URL(migrationFiles[0], migrationsDir), "utf8");
const route = readFileSync(new URL("../src/app/confirm-deletion/page.tsx", import.meta.url), "utf8");
const pgTap = readFileSync(new URL("../supabase/tests/account_deletion_finalization.test.sql", import.meta.url), "utf8");

test("finalization migration is service-role-only and uses a pinned empty search_path", () => {
  assert.match(migration, /SECURITY DEFINER/);
  assert.match(migration, /SET search_path = ''/);
  assert.match(migration, /REVOKE ALL ON FUNCTION public\.complete_account_deletion_request\(uuid\)[\s\S]*FROM PUBLIC, anon, authenticated, service_role/);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.complete_account_deletion_request\(uuid\)[\s\S]*TO service_role/);
});

test("finalization only closes a detached, confirmed request and clears the consumed token", () => {
  assert.match(migration, /v_user_id IS NOT NULL/);
  assert.match(migration, /v_token_hash IS NULL/);
  assert.match(migration, /v_confirmed_at IS NULL/);
  assert.match(migration, /v_status = 'fulfilled'/);
  assert.match(migration, /v_expires_at IS NULL/);
  assert.match(migration, /v_status <> 'requested'/);
  assert.match(migration, /v_expires_at <= v_confirmed_at/);
  assert.match(migration, /SET status = 'fulfilled'/);
  assert.match(migration, /SET token_hash = NULL,[\s\S]*expires_at = NULL/);
});

test("confirmation POST invokes the finalization RPC after Auth deletion", () => {
  const deleteAt = route.indexOf("auth.admin.deleteUser(request.user_id)");
  const finalizeAt = route.indexOf("complete_account_deletion_request");
  assert.ok(deleteAt >= 0 && finalizeAt > deleteAt);
  assert.match(route, /attempt <= 2 && !finalized/);
  assert.match(route, /status=ok-untracked/);
  assert.match(route, /status === "ok-untracked"/);
});

test("pgTAP covers role isolation, request-state transition, token clearing and idempotence", () => {
  assert.match(pgTap, /service_role/);
  assert.match(pgTap, /DELETE FROM auth\.users/);
  assert.match(pgTap, /SELECT\s+user_id\s+FROM\s+public\.account_deletion_requests/);
  assert.match(pgTap, /NULL::uuid/);
  assert.match(pgTap, /'fulfilled'::text/);
  assert.match(pgTap, /token_hash/);
  assert.match(pgTap, /expires_at/);
  assert.match(pgTap, /idempotent/);
  assert.match(pgTap, /under_review/);
  assert.match(pgTap, /at or after token expiry/);
});
