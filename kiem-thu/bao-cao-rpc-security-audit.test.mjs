import assert from "node:assert/strict";
import test from "node:test";
import {
  buildRpcAuditReport,
  parseFunctionAclStatements,
  parseFunctionDefinitions,
} from "../scripts/security-definer-rpc-audit.mjs";

const fixture = `
CREATE OR REPLACE FUNCTION public.read_my_profile(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF p_user_id <> auth.uid() THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  RETURN '{}'::jsonb;
END;
$function$;

CREATE OR REPLACE FUNCTION public.server_only(p_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$ SELECT true $$;

REVOKE ALL ON FUNCTION public.read_my_profile(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.read_my_profile(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.server_only(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.server_only(uuid) TO service_role;
`;

test("RPC audit parses SECURITY DEFINER function signature, body hints and empty search_path", () => {
  const functions = parseFunctionDefinitions(fixture, "fixture.sql");
  assert.equal(functions.length, 2);
  const profile = functions.find((item) => item.name === "read_my_profile");
  assert.ok(profile);
  assert.equal(profile.key, "public.read_my_profile(uuid)");
  assert.equal(profile.emptySearchPath, true);
  assert.deepEqual(profile.authGuardHints, ["auth.uid()"]);
});

test("RPC audit parses per-signature GRANT and REVOKE statements in order", () => {
  const changes = parseFunctionAclStatements(fixture);
  assert.deepEqual(changes.map((item) => [item.key, item.action, item.roles, item.allowed]), [
    ["public.read_my_profile(uuid)", "REVOKE", ["PUBLIC", "ANON"], false],
    ["public.read_my_profile(uuid)", "GRANT", ["AUTHENTICATED"], true],
    ["public.server_only(uuid)", "REVOKE", ["PUBLIC", "ANON", "AUTHENTICATED"], false],
    ["public.server_only(uuid)", "GRANT", ["SERVICE_ROLE"], true],
  ]);
});

test("RPC audit distinguishes recipient-callable and server-only functions without declaring authorization safe", () => {
  const functions = parseFunctionDefinitions(fixture, "fixture.sql");
  const changes = parseFunctionAclStatements(fixture);
  const report = buildRpcAuditReport(functions, changes, new Map([["read_my_profile", new Set(["src/app/profile/actions.ts"])]]));
  assert.equal(report.summary.publicSecurityDefiner, 2);
  assert.equal(report.summary.authenticatedCallable, 1);
  assert.equal(report.summary.anonCallable, 0);
  assert.match(report.markdown, /có nghĩa source migrations thể hiện EXECUTE/);
  assert.match(report.markdown, /src\/app\/profile\/actions\.ts/);
  assert.match(report.markdown, /không phải\*\* xác minh ACL trên Supabase Hosted/);
});

test("RPC ACL parser supports a later REVOKE overriding an earlier GRANT", () => {
  const changes = parseFunctionAclStatements(`
    GRANT EXECUTE ON FUNCTION public.change_role(uuid) TO authenticated;
    REVOKE EXECUTE ON FUNCTION public.change_role(uuid) FROM authenticated;
  `);
  const functions = parseFunctionDefinitions(`
    CREATE FUNCTION public.change_role(p_id uuid) RETURNS void
    LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT; $$;
  `);
  const report = buildRpcAuditReport(functions, changes);
  assert.equal(report.summary.authenticatedCallable, 0);
});

test("RPC audit applies PUBLIC EXECUTE to anonymous and authenticated effective access", () => {
  const functions = parseFunctionDefinitions(`
    CREATE FUNCTION public.public_entry(p_id uuid) RETURNS boolean
    LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT true $$;
    GRANT EXECUTE ON FUNCTION public.public_entry(uuid) TO PUBLIC;
  `);
  const changes = parseFunctionAclStatements(`
    GRANT EXECUTE ON FUNCTION public.public_entry(uuid) TO PUBLIC;
  `);
  const report = buildRpcAuditReport(functions, changes);
  assert.equal(report.summary.publicCallable, 1);
  assert.equal(report.summary.anonCallable, 1);
  assert.equal(report.summary.authenticatedCallable, 1);
});

test("RPC audit leaves missing per-function ACL evidence as unknown, not deny", () => {
  const functions = parseFunctionDefinitions(`
    CREATE FUNCTION public.no_acl_evidence(p_id uuid) RETURNS boolean
    LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT true $$;
  `);
  const report = buildRpcAuditReport(functions, []);
  assert.equal(report.summary.unknownAcl, 1);
  assert.match(report.markdown, /Chưa xác định/);
});
