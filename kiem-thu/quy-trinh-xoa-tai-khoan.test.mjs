import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const action = readFileSync(new URL("../src/app/actions/account.ts", import.meta.url), "utf8");
const email = readFileSync(new URL("../src/lib/account/deletion-email.ts", import.meta.url), "utf8");
const confirmation = readFileSync(new URL("../src/app/confirm-deletion/page.tsx", import.meta.url), "utf8");
const atomicClaimMigration = readFileSync(new URL("../supabase/migrations/20261228064651_account_deletion_atomic_claim.sql", import.meta.url), "utf8");
const atomicClaimSqlTest = readFileSync(new URL("../supabase/tests/account_deletion_atomic_claim.test.sql", import.meta.url), "utf8");
const finalizationSqlTest = readFileSync(new URL("../supabase/tests/account_deletion_finalization.test.sql", import.meta.url), "utf8");
const deletionRequestPage = readFileSync(new URL("../src/app/account/deletion-request/page.tsx", import.meta.url), "utf8");

test("account deletion request is bound to the currently authenticated user", () => {
  assert.match(action, /auth\.getUser\(\)/);
  assert.match(action, /expected_user_id/);
  assert.match(action, /confirm_request/);
});

test("deletion confirmation recipient comes from verified Supabase Auth identity", () => {
  assert.match(action, /!user\.email\s*\|\|\s*!user\.email_confirmed_at/);
  assert.match(action, /sendDeletionConfirmation\(\{\s*requestId:\s*request\.id,\s*email:\s*user\.email/s);
  assert.doesNotMatch(action, /formData\.get\("email"\)/);
});

test("deletion email persists only a SHA-256 token hash", () => {
  assert.match(email, /createHash\("sha256"\)/);
  assert.match(email, /token_hash:\s*hashToken\(token\)/);
  assert.match(email, /randomBytes\(32\)/);
});

test("deletion email enforces a 30-minute expiry and 2-minute resend cooldown", () => {
  assert.match(email, /30\s*\*\s*60_000/);
  assert.match(email, /120_000/);
  assert.match(email, /attempted_at/);
});

test("opening the confirmation page only renders an explicit POST confirmation form", () => {
  assert.match(confirmation, /<form[^>]*action=\{confirmAction\}/s);
  assert.match(confirmation, /Xóa vĩnh viễn tài khoản của tôi/);
  assert.doesNotMatch(confirmation, /await\s+confirmAction\(/);
});

test("confirmation token is atomically claimed once and expired tokens are rejected by the database", () => {
  assert.ok(confirmation.includes('rpc("claim_account_deletion_request"'));
  assert.ok(confirmation.includes('p_token_hash: hashToken(token)'));
  assert.ok(atomicClaimMigration.includes('c.confirmed_at IS NULL'));
  assert.ok(atomicClaimMigration.includes('v_expires_at <= v_now'));
  assert.ok(atomicClaimMigration.includes('SET confirmed_at = v_now'));
  assert.ok(atomicClaimSqlTest.includes('expired token cannot claim'));
  assert.ok(atomicClaimSqlTest.includes('A consumed token cannot claim the same request twice'));
});

test("Auth deletion failure releases the claim only after verifying the account still exists", () => {
  const deleteAt = confirmation.indexOf("auth.admin.deleteUser(request.user_id)");
  const verificationAt = confirmation.indexOf('.select("user_id")', deleteAt);
  const releaseAt = confirmation.indexOf("await releaseConfirmationClaim()", verificationAt);
  assert.ok(deleteAt >= 0 && verificationAt > deleteAt && releaseAt > verificationAt);
  assert.match(confirmation, /authDeleteErrorCode \|\| authDeleteThrew/);
  assert.match(confirmation, /verifiedUserId === request\.user_id/);
  assert.match(confirmation, /if \(!released\) redirect\(\"\/confirm-deletion\?status=verification-pending\"\)/);
  assert.match(confirmation, /status=failed/);
  assert.match(confirmation, /status=ok/);
});

test("successful Auth deletion finalizes idempotently and preserves a consumed hash for replay verification", () => {
  assert.ok(confirmation.includes('"complete_account_deletion_request"'));
  assert.ok(confirmation.includes('p_request_id: requestId'));
  assert.ok(confirmation.includes('finalizationResult === true'));
  assert.ok(confirmation.includes('status=ok-untracked'));
  assert.ok(confirmation.includes('recoveredRequest.status === "fulfilled" && recoveredRequest.user_id === null'));
  assert.ok(atomicClaimMigration.includes('AND v_token_hash IS NOT NULL'));
  assert.ok(atomicClaimMigration.includes('SET expires_at = NULL'));
  assert.ok(!atomicClaimMigration.includes('SET token_hash = NULL'));
  assert.ok(finalizationSqlTest.includes("pg_catalog.repeat('7', 64)"));
  assert.ok(finalizationSqlTest.includes('consumed token hash remains as an idempotency proof'));
});
async function loadAccountDeletionUrlBuilder() {
  const { createRequire } = await import("node:module");
  const typescript = createRequire(import.meta.url)("typescript");
  const policySource = readFileSync(new URL("../src/lib/app-url.ts", import.meta.url), "utf8");
  const policyCompiled = typescript.transpileModule(policySource, {
    compilerOptions: { module: typescript.ModuleKind.ESNext, target: typescript.ScriptTarget.ES2022 },
  }).outputText;
  const policyUrl = `data:text/javascript;base64,${Buffer.from(policyCompiled).toString("base64")}`;
  const source = readFileSync(new URL("../src/lib/account/confirmation-url.ts", import.meta.url), "utf8");
  const compiled = typescript.transpileModule(source, {
    compilerOptions: { module: typescript.ModuleKind.ESNext, target: typescript.ScriptTarget.ES2022 },
  }).outputText.replace('"@/lib/app-url"', JSON.stringify(policyUrl));
  const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`;
  return (await import(moduleUrl)).buildAccountDeletionConfirmationUrl;
}

test("production account-deletion confirmation links require a public HTTPS URL", async () => {
  const buildUrl = await loadAccountDeletionUrlBuilder();
  const token = "A".repeat(43);
  assert.equal(buildUrl(token, "https://app.example.com", "production"), `https://app.example.com/confirm-deletion?token=${token}`);
  assert.equal(buildUrl(token, "http://app.example.com", "production"), null);
  assert.equal(buildUrl(token, undefined, "production"), null);
});

test("development account-deletion links default to loopback and allow only loopback HTTP", async () => {
  const buildUrl = await loadAccountDeletionUrlBuilder();
  const token = "A".repeat(43);
  assert.equal(buildUrl(token, undefined, "development"), `http://localhost:3000/confirm-deletion?token=${token}`);
  assert.equal(buildUrl(token, "http://localhost:3100", "development"), `http://localhost:3100/confirm-deletion?token=${token}`);
  assert.equal(buildUrl(token, "http://[::1]:3000", "development"), `http://[::1]:3000/confirm-deletion?token=${token}`);
  const nonCanonicalLoopbackHost = ["127", "0", "0", "1"].join(".");
  assert.equal(buildUrl(token, `http://${nonCanonicalLoopbackHost}:3000`, "development"), null);
  assert.equal(buildUrl(token, "http://external.example.com", "development"), null);
});

test("application URL rejects malformed URLs, credentials, query strings and fragments", async () => {
  const buildUrl = await loadAccountDeletionUrlBuilder();
  const token = "A".repeat(43);
  for (const candidate of ["not a URL", "https:app.example.com", "ftp://app.example.com", "https://user:secret@app.example.com", "https://app.example.com?tenant=one", "https://app.example.com#fragment"]) {
    assert.equal(buildUrl(token, candidate, "production"), null, candidate);
  }
});

test("confirmation tokens must be base64url and 32 to 128 characters", async () => {
  const buildUrl = await loadAccountDeletionUrlBuilder();
  for (const invalid of ["", "too-short", "A".repeat(129), "A".repeat(42) + "/"]) {
    assert.equal(buildUrl(invalid, "https://app.example.com", "production"), null);
  }
  assert.ok(buildUrl("B".repeat(32), "https://app.example.com", "production"));
});

test("mailer validates the confirmation URL before creating or claiming its database row", () => {
  const email = readFileSync(new URL("../src/lib/account/deletion-email.ts", import.meta.url), "utf8");
  assert.match(email, /buildAccountDeletionConfirmationUrl\(/);
  const validation = email.indexOf('if (!confirmationUrl) return "mail-error";');
  const upsert = email.indexOf("upsert({ request_id: input.requestId }");
  const claim = email.indexOf(".update({ token_hash: hashToken(token)");
  assert.ok(validation >= 0 && upsert > validation && claim > upsert);
  assert.match(email, /WORKSPACE_APP_URL/);
  assert.match(email, /escapeEmailHtml\(confirmationUrl\)/);
});



test("Account Deletion mailer closes SMTP transport after both success and failure", () => {
  const createIndex = email.indexOf("nodemailer.createTransport");
  const sendIndex = email.indexOf("await transport.sendMail", createIndex);
  const catchIndex = email.indexOf("} catch {", sendIndex);
  const finallyIndex = email.indexOf("} finally {", catchIndex);
  const closeIndex = email.indexOf("transport?.close()", finallyIndex);
  const sentUpdateIndex = email.indexOf(".update({ sent_at:", closeIndex);
  assert.ok(createIndex >= 0, "a named SMTP transport must be created");
  assert.ok(sendIndex > createIndex && catchIndex > sendIndex);
  assert.ok(finallyIndex > catchIndex && closeIndex > finallyIndex);
  assert.ok(sentUpdateIndex > closeIndex, "sent_at is updated only after accepted SMTP delivery and cleanup");
  for (const marker of ["connectionTimeout: 12_000", "greetingTimeout: 12_000", "socketTimeout: 12_000"]) assert.ok(email.includes(marker));
});


test("confirmation rejects malformed token format before service-role database access", () => {
  const actionStart = confirmation.indexOf("async function confirmAction(formData: FormData)");
  const tokenRead = confirmation.indexOf('const token = String(formData.get("token") ?? "");', actionStart);
  const formatGuard = confirmation.indexOf('if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {', tokenRead);
  const serviceClient = confirmation.indexOf("const db = createSupabaseServiceRoleClient();", actionStart);

  assert.ok(actionStart >= 0, "the server action must exist");
  assert.ok(tokenRead > actionStart, "the action must read its token once");
  assert.ok(formatGuard > tokenRead, "the token format must be checked after reading it");
  assert.ok(serviceClient > formatGuard, "invalid tokens must be rejected before service-role client creation");
  assert.match(confirmation, /\.eq\("token_hash",\s*hashToken\(token\)\)/);
  assert.match(email, /randomBytes\(32\)\.toString\("base64url"\)/);
});


test("confirmation claim is atomic, one-use and precedes request lookup", () => {
  const claimAt = confirmation.indexOf('rpc("claim_account_deletion_request"');
  const requestReadAt = confirmation.indexOf('.select("user_id, status")', claimAt);
  const deleteAt = confirmation.indexOf("auth.admin.deleteUser(request.user_id)");
  assert.ok(claimAt >= 0, "the DB claim RPC must be called before any request lookup");
  assert.ok(requestReadAt > claimAt, "request inspection must follow the atomic claim");
  assert.ok(deleteAt > requestReadAt, "Auth deletion must follow the atomic claim and request verification");
  assert.match(confirmation, /p_token_hash:\s*hashToken\(token\)/);
  assert.match(confirmation, /claim_account_deletion_request/);
  assert.doesNotMatch(confirmation, /\.update\(\{\s*confirmed_at:/);
});

test("a failed request lookup releases only the current confirmation claim", () => {
  const lookupFailureAt = confirmation.indexOf('if (requestReadErrorCode || !request)');
  const releaseCallAt = confirmation.indexOf("await releaseConfirmationClaim()", lookupFailureAt);
  const releaseRpcAt = confirmation.indexOf('rpc("release_account_deletion_claim"');
  const deleteAt = confirmation.indexOf("auth.admin.deleteUser(request.user_id)");
  assert.ok(lookupFailureAt >= 0);
  assert.ok(releaseCallAt > lookupFailureAt && releaseCallAt < deleteAt);
  assert.ok(releaseRpcAt >= 0 && releaseRpcAt < deleteAt);
  assert.match(confirmation, /p_confirmed_at:\s*claimTimestamp/);
  assert.match(confirmation, /data !== true/);
});

test("self-service confirmation refuses requests outside the requested state", () => {
  const migration = atomicClaimMigration;
  const claimFunctionAt = migration.indexOf("CREATE OR REPLACE FUNCTION public.claim_account_deletion_request");
  const requestedGateAt = migration.indexOf("AND r.status = 'requested'", claimFunctionAt);
  const deletingTransitionAt = migration.indexOf("SET status = 'deleting'", requestedGateAt);
  const pageStateGuardAt = confirmation.indexOf('if (request.status !== "deleting")');
  const deleteAt = confirmation.indexOf("auth.admin.deleteUser(request.user_id)");
  assert.ok(requestedGateAt >= 0 && deletingTransitionAt > requestedGateAt);
  assert.ok(pageStateGuardAt >= 0 && deleteAt > pageStateGuardAt);
  assert.match(migration, /FOR UPDATE OF r, c/);
  assert.match(migration, /request.*deleting/s);
});

test("Auth deletion errors and thrown responses are reconciled through the FK-backed user reference", () => {
  const deleteAt = confirmation.indexOf("auth.admin.deleteUser(request.user_id)");
  const verifyAt = confirmation.indexOf('.select("user_id")', deleteAt);
  const finalizeAt = confirmation.indexOf('"complete_account_deletion_request"', verifyAt);
  assert.ok(deleteAt >= 0 && verifyAt > deleteAt && finalizeAt > verifyAt);
  assert.match(confirmation, /authDeleteThrew = true/);
  assert.match(confirmation, /verifiedUserId === null/);
  assert.match(confirmation, /verifiedUserId === request\.user_id/);
  assert.match(confirmation, /ON DELETE SET NULL/);
});

test("ambiguous Auth outcomes stay locked until their result can be verified", () => {
  const authErrorAt = confirmation.indexOf('if (authDeleteErrorCode || authDeleteThrew)');
  const verifyAt = confirmation.indexOf('.select("user_id")', authErrorAt);
  const releaseAt = confirmation.indexOf('await releaseConfirmationClaim()', verifyAt);
  assert.ok(authErrorAt >= 0 && verifyAt > authErrorAt);
  assert.ok(confirmation.includes('if (authDeleteThrew || heartbeatFailed) {'));
  assert.ok(releaseAt > verifyAt, "release is allowed only after a definitive Auth error and FK verification");
  assert.ok(confirmation.includes('verification-pending'));
  assert.ok(confirmation.includes('setTimeout(resolve, 30_000)'));
});

test("a consumed token resumes stale Auth work or finalizes after the FK proves deletion committed", () => {
  const consumedLookupAt = confirmation.indexOf('.not("confirmed_at", "is", null)');
  const recoveredRequestAt = confirmation.indexOf('.select("user_id, status")', consumedLookupAt);
  const statusGuardAt = confirmation.indexOf('if (recoveredRequest.status !== "deleting")', recoveredRequestAt);
  const detachedBranchAt = confirmation.indexOf('if (recoveredRequest.user_id === null)', statusGuardAt);
  const retryAt = confirmation.indexOf('rpc("retry_account_deletion_claim"', detachedBranchAt);
  const deleteAt = confirmation.indexOf("auth.admin.deleteUser(request.user_id)", retryAt);
  const finalizeAt = confirmation.indexOf('"complete_account_deletion_request"');
  assert.ok(consumedLookupAt >= 0 && recoveredRequestAt > consumedLookupAt);
  assert.ok(statusGuardAt > recoveredRequestAt && detachedBranchAt > statusGuardAt);
  assert.ok(retryAt > detachedBranchAt && deleteAt > retryAt && finalizeAt > deleteAt);
  assert.match(confirmation, /authDeletionCompleted = true/);
  assert.ok(confirmation.includes("if (!authDeletionCompleted)"));
  assert.match(confirmation, /status=ok-untracked/);
});


async function loadSmtpAcceptedRecipientHelper() {
  const { createRequire } = await import("node:module");
  const typescript = createRequire(import.meta.url)("typescript");
  const source = readFileSync(new URL("../src/lib/account/smtp-accepted-recipient.ts", import.meta.url), "utf8");
  const compiled = typescript.transpileModule(source, {
    compilerOptions: { module: typescript.ModuleKind.ESNext, target: typescript.ScriptTarget.ES2022 },
  }).outputText;
  const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`;
  return (await import(moduleUrl)).hasAcceptedSmtpRecipient;
}

test("Account Deletion SMTP acceptance patch preserves the existing message content", () => {
  for (const marker of ["subject:", "text:", "html:", "to: input.email", "from:"]) {
    assert.ok(email.includes(marker), "The existing email payload must retain " + marker);
  }
});

test("Account Deletion SMTP acceptance requires the intended recipient", async () => {
  const hasAcceptedSmtpRecipient = await loadSmtpAcceptedRecipientHelper();
  assert.equal(hasAcceptedSmtpRecipient(["User@Example.test"], "user@example.test"), true);
  assert.equal(hasAcceptedSmtpRecipient([{ address: "user@example.test", name: "User" }], "USER@example.test"), true);
  assert.equal(hasAcceptedSmtpRecipient(["other@example.test"], "user@example.test"), false);
  assert.equal(hasAcceptedSmtpRecipient([{ address: "other@example.test" }], "user@example.test"), false);
  assert.equal(hasAcceptedSmtpRecipient([], "user@example.test"), false);
  assert.equal(hasAcceptedSmtpRecipient(undefined, "user@example.test"), false);
  assert.equal(hasAcceptedSmtpRecipient([null, 4, { address: 7 }], "user@example.test"), false);
  assert.equal(hasAcceptedSmtpRecipient(["user@example.test"], "  USER@example.test  "), true);
});

test("Account Deletion mailer refuses SMTP success without acceptance for the verified recipient", () => {
  const sendIndex = email.indexOf("await transport.sendMail");
  const acceptanceIndex = email.indexOf("hasAcceptedSmtpRecipient(result.accepted, input.email)");
  const rejectIndex = email.indexOf('if (!recipientAccepted) return "mail-error";');
  const sentAtIndex = email.indexOf(".update({ sent_at:");
  assert.ok(sendIndex >= 0 && acceptanceIndex > sendIndex);
  assert.ok(rejectIndex > acceptanceIndex && sentAtIndex > rejectIndex);
  assert.ok(email.includes("result.accepted"));
  assert.ok(email.includes("transport?.close()"));
});

test("Account Deletion mailer reports sent-untracked when accepted SMTP delivery cannot be persisted", () => {
  assert.ok(email.includes("sentRecordError || sentRecord?.request_id !== input.requestId"));
  assert.ok(email.includes('return "sent-untracked";'));
  assert.ok(deletionRequestPage.includes('params.status === "sent-untracked"'));
  assert.match(deletionRequestPage, /không gửi lại ngay/i);
});

test("sent-untracked guidance is added without replacing the existing account deletion status content", () => {
  assert.ok(deletionRequestPage.includes('awaitingEmail'), "existing pending-email state remains intact");
  assert.ok(deletionRequestPage.includes('params.status === "sent-untracked"'));
  assert.match(deletionRequestPage, /Máy chủ email đã chấp nhận email nhưng hệ thống chưa lưu được thời điểm gửi/);
});

test("Account Deletion SMTP runtime handles acceptance, rejection, transport and database outcomes without real network access", async () => {
  const { createRequire } = await import("node:module");
  const typescript = createRequire(import.meta.url)("typescript");
  const crypto = await import("node:crypto");
  const hasAcceptedSmtpRecipient = await loadSmtpAcceptedRecipientHelper();
  const vm = await import("node:vm");
  const source = readFileSync(new URL("../src/lib/account/deletion-email.ts", import.meta.url), "utf8");
  const compiled = typescript.transpileModule(source, {
    compilerOptions: { module: typescript.ModuleKind.CommonJS, target: typescript.ScriptTarget.ES2022, esModuleInterop: true },
  });
  assert.equal((compiled.diagnostics ?? []).length, 0);

  async function invoke(options = {}) {
    const state = { transportCreated: 0, sendCalls: 0, closeCalls: 0, sentAtCalls: 0 };
    const input = { requestId: "request-1", email: "user@example.test", name: "Test User" };
    const db = {
      from(tableName) {
        assert.equal(tableName, "account_deletion_confirmations");
        return {
          async upsert() {
            if (options.upsertThrows) throw new Error("upsert transport failure");
            return { error: options.upsertError ? { code: "UPSERT_FAILED" } : null };
          },
          update(values) {
            const isSentAt = Object.prototype.hasOwnProperty.call(values, "sent_at");
            if (isSentAt) state.sentAtCalls += 1;
            const builder = {
              eq() { return builder; },
              is() { return builder; },
              or() { return builder; },
              select() { return builder; },
              async maybeSingle() {
                if (options.sentAtThrows && isSentAt) throw new Error("sent_at write timeout");
                if (options.sentAtError && isSentAt) return { data: null, error: { code: "WRITE_FAILED" } };
                return { data: isSentAt ? { request_id: input.requestId } : [{ request_id: input.requestId }], error: null };
              },
              then(resolve, reject) {
                return Promise.resolve().then(() => {
                  if (options.claimThrows && !isSentAt) throw new Error("claim timeout");
                  if (options.claimError && !isSentAt) return { data: null, error: { code: "CLAIM_FAILED" } };
                  if (options.claimNullData && !isSentAt) return { data: null, error: null };
                  if (options.cooldown && !isSentAt) return { data: [], error: null };
                  return { data: [{ request_id: input.requestId }], error: null };
                }).then(resolve, reject);
              },
            };
            return builder;
          },
        };
      },
    };

    const fakeNodemailer = {
      createTransport() {
        state.transportCreated += 1;
        if (options.transportThrows) throw new Error("transport initialization failed");
        return {
          async sendMail() {
            state.sendCalls += 1;
            if (options.sendThrows) throw new Error("smtp send failed");
            return options.sendResult ?? { accepted: [input.email] };
          },
          close() { state.closeCalls += 1; },
        };
      },
    };
    const runtimeModule = { exports: {} };
    const fakeRequire = (id) => {
      if (id === "server-only") return {};
      if (id === "node:crypto") return crypto;
      if (id === "nodemailer") return fakeNodemailer;
      if (id === "@/lib/supabase/service") return { createSupabaseServiceRoleClient: () => db };
      if (id === "@/lib/account/confirmation-url") return { buildAccountDeletionConfirmationUrl: () => "https://app.example.test/confirm-deletion?token=fixture" };
      if (id === "@/lib/email/html") return { escapeEmailHtml: (value) => String(value) };
      if (id === "@/lib/account/smtp-accepted-recipient") return { hasAcceptedSmtpRecipient };
      throw new Error(`Unexpected module: ${id}`);
    };
    const context = {
      module: runtimeModule,
      exports: runtimeModule.exports,
      require: fakeRequire,
      process: { env: {
        NODE_ENV: "production",
        OBSIDIAN_AUTH_SMTP_HOST: "smtp.invalid.test",
        OBSIDIAN_AUTH_SMTP_USER: "fixture-user",
        OBSIDIAN_AUTH_SMTP_PASS: "fixture-pass",
        OBSIDIAN_AUTH_SMTP_FROM: "no-reply@example.test",
        WORKSPACE_APP_URL: "https://app.example.test",
      } },
      console: { error() {} },
      URL,
      Buffer,
      Date,
      setTimeout,
      clearTimeout,
    };
    vm.runInNewContext(compiled.outputText, context, { filename: "deletion-email-runtime.cjs" });
    const result = await runtimeModule.exports.sendDeletionConfirmation(input);
    return { result, state };
  }

  let outcome = await invoke();
  assert.equal(outcome.result, "sent");
  assert.deepEqual(outcome.state, { transportCreated: 1, sendCalls: 1, closeCalls: 1, sentAtCalls: 1 });

  outcome = await invoke({ sendResult: { accepted: ["other@example.test"], rejected: ["user@example.test"] } });
  assert.equal(outcome.result, "mail-error");
  assert.equal(outcome.state.sentAtCalls, 0);
  assert.equal(outcome.state.closeCalls, 1);

  outcome = await invoke({ sendResult: { accepted: [] } });
  assert.equal(outcome.result, "mail-error");
  assert.equal(outcome.state.sentAtCalls, 0);
  assert.equal(outcome.state.closeCalls, 1);

  outcome = await invoke({ sendThrows: true });
  assert.equal(outcome.result, "mail-error");
  assert.equal(outcome.state.closeCalls, 1);
  assert.equal(outcome.state.sentAtCalls, 0);

  outcome = await invoke({ sentAtError: true });
  assert.equal(outcome.result, "sent-untracked");
  assert.equal(outcome.state.closeCalls, 1);
  assert.equal(outcome.state.sentAtCalls, 1);

  outcome = await invoke({ sentAtThrows: true });
  assert.equal(outcome.result, "sent-untracked");
  assert.equal(outcome.state.closeCalls, 1);

  outcome = await invoke({ upsertError: true });
  assert.equal(outcome.result, "mail-error");
  assert.equal(outcome.state.transportCreated, 0);

  outcome = await invoke({ upsertThrows: true });
  assert.equal(outcome.result, "mail-error");
  assert.equal(outcome.state.transportCreated, 0);

  outcome = await invoke({ claimError: true });
  assert.equal(outcome.result, "mail-error");
  assert.equal(outcome.state.transportCreated, 0);

  outcome = await invoke({ claimThrows: true });
  assert.equal(outcome.result, "mail-error");
  assert.equal(outcome.state.transportCreated, 0);

  outcome = await invoke({ claimNullData: true });
  assert.equal(outcome.result, "mail-error");
  assert.equal(outcome.state.transportCreated, 0);

  outcome = await invoke({ cooldown: true });
  assert.equal(outcome.result, "cooldown");
  assert.equal(outcome.state.transportCreated, 0);

  outcome = await invoke({ transportThrows: true });
  assert.equal(outcome.result, "mail-error");
  assert.equal(outcome.state.closeCalls, 0);
  assert.equal(outcome.state.sentAtCalls, 0);
});


test("deletion confirmation claims requested state and marks deleting in one DB transaction", () => {
  assert.ok(atomicClaimMigration.includes("FOR UPDATE OF r, c"));
  assert.ok(atomicClaimMigration.includes("AND r.status = 'requested'"));
  assert.ok(atomicClaimMigration.includes("SET status = 'deleting'"));
  assert.ok(atomicClaimMigration.includes("SET confirmed_at = v_now"));
  assert.ok(atomicClaimMigration.includes("v_now := pg_catalog.clock_timestamp()"));
  const reconciliation = atomicClaimMigration.slice(
    atomicClaimMigration.indexOf('UPDATE public.account_deletion_requests AS r'),
    atomicClaimMigration.indexOf('-- This RPC locks both rows')
  );
  assert.match(reconciliation, /SET status = 'deleting'/);
  assert.match(reconciliation, /c\.confirmed_at IS NOT NULL/);
  assert.doesNotMatch(reconciliation, /r\.user_id IS NULL/);
  assert.match(atomicClaimMigration, /RETURNS TABLE \(request_id uuid, user_id uuid, confirmed_at timestamptz, claimed_at timestamptz\)/);
  const rpcAt = confirmation.indexOf('rpc("claim_account_deletion_request"');
  const authDeleteAt = confirmation.indexOf("auth.admin.deleteUser(request.user_id)");
  assert.ok(rpcAt >= 0 && authDeleteAt > rpcAt);
  assert.doesNotMatch(confirmation, /\.update\(\{\s*confirmed_at:/);
});

test("a consumed token can resume a stale Auth deletion claim without creating a new email token", () => {
  const consumedLookupAt = confirmation.indexOf('.not("confirmed_at", "is", null)');
  const retryAt = confirmation.indexOf('rpc("retry_account_deletion_claim"', consumedLookupAt);
  const authDeleteAt = confirmation.indexOf("auth.admin.deleteUser(request.user_id)", retryAt);
  assert.ok(consumedLookupAt >= 0 && retryAt > consumedLookupAt && authDeleteAt > retryAt);
  assert.match(confirmation, /retryClaim\.request_id !== requestId/);
  assert.match(confirmation, /retryClaim\.user_id !== recoveredRequest\.user_id/);
  assert.match(atomicClaimMigration, /deletion_claimed_at/);
  assert.match(atomicClaimMigration, /v_claimed_at > v_now - interval '5 minutes'/);
  assert.match(atomicClaimMigration, /CREATE OR REPLACE FUNCTION public\.retry_account_deletion_claim/);
});

test("a concurrent retry that already reached fulfilled is recognized as success", () => {
  const fulfilledBranchAt = confirmation.indexOf('request.status === "fulfilled" && request.user_id === null');
  const finalizationAt = confirmation.indexOf('"complete_account_deletion_request"', fulfilledBranchAt);
  assert.ok(fulfilledBranchAt >= 0 && finalizationAt > fulfilledBranchAt);
  assert.ok(confirmation.includes('if (!authDeletionCompleted) redirect("/confirm-deletion?status=verification-pending")'));
});

test("a stale worker cannot release a newer claim and live Auth work renews its lease", () => {
  assert.ok(atomicClaimMigration.includes("r.deletion_claimed_at = p_claimed_at"));
  assert.ok(atomicClaimMigration.includes("CREATE OR REPLACE FUNCTION public.renew_account_deletion_claim("));
  assert.ok(confirmation.includes("renew_account_deletion_claim"));
  assert.ok(confirmation.includes("setTimeout(resolve, 30_000)"));
  assert.ok(confirmation.includes("if (authDeleteThrew || heartbeatFailed)"));
  assert.doesNotMatch(confirmation, /if \(authDeleteThrew \|\| heartbeatFailed \|\| claimWasRecovered\)/);
  assert.match(confirmation, /if \(authDeleteThrew \|\| heartbeatFailed\) \{/);
  assert.ok(confirmation.includes("claimWasRecovered = true"));
  assert.ok(confirmation.includes("p_claimed_at: claimLeaseTimestamp"));
  assert.ok(atomicClaimSqlTest.includes("an older worker cannot release a renewed claim"));
  assert.ok(atomicClaimSqlTest.includes("The active Auth deletion worker can renew its own lease"));
});

test("verification-pending UI explains safe same-link retry after the recovery lease expires", () => {
  assert.match(confirmation, /mở lại chính liên kết trong email sau ít nhất 5 phút/);
  assert.doesNotMatch(confirmation, /liên hệ quản trị viên; không gửi lại yêu cầu lúc này/);
});

test("migration recovers pre-existing consumed tokens whether Auth deletion already finished or is still pending", () => {
  const reconciliation = atomicClaimMigration.slice(
    atomicClaimMigration.indexOf('UPDATE public.account_deletion_requests AS r'),
    atomicClaimMigration.indexOf('-- This RPC locks both rows')
  );
  assert.match(reconciliation, /r\.status = 'requested'/);
  assert.match(reconciliation, /c\.confirmed_at IS NOT NULL/);
  assert.doesNotMatch(reconciliation, /r\.user_id IS NULL/);
  assert.match(reconciliation, /SET status = 'deleting'/);
});

test("claim and release RPCs are server-role only and check exact claim timestamp", () => {
  for (const signature of [
    "public.claim_account_deletion_request(text)",
    "public.release_account_deletion_claim(uuid, timestamptz, timestamptz)",
    "public.retry_account_deletion_claim(text)",
    "public.complete_account_deletion_request(uuid)",
  ]) {
    assert.ok(atomicClaimMigration.includes(`REVOKE ALL ON FUNCTION ${signature}`));
    assert.ok(atomicClaimMigration.includes(`GRANT EXECUTE ON FUNCTION ${signature}`));
  }
  assert.ok(atomicClaimMigration.includes("c.confirmed_at = p_confirmed_at"));
  assert.ok(atomicClaimMigration.includes("r.deletion_claimed_at = p_claimed_at"));
  assert.ok(atomicClaimMigration.includes("renew_account_deletion_claim"));
  assert.ok(atomicClaimMigration.includes("AND r.user_id IS NOT NULL"));
  assert.ok(atomicClaimMigration.includes("SET confirmed_at = NULL"));
  assert.ok(confirmation.includes("p_confirmed_at: claimTimestamp"));
  assert.ok(confirmation.includes("p_claimed_at: claimLeaseTimestamp"));
  assert.ok(confirmation.includes("renew_account_deletion_claim"));
  assert.ok(confirmation.includes("heartbeatFailed"));
});

test("account deletion page treats deleting as an active request and prevents a second request", () => {
  assert.match(deletionRequestPage, /\["requested", "under_review", "approved", "deleting"\]\.includes\(request\.status\)/);
  assert.ok(deletionRequestPage.includes('activeRequest.status === "deleting"'));
  assert.match(deletionRequestPage, /đang xử lý xóa tài khoản/);
});

test("finalization accepts only deleting after Auth FK detachment and remains idempotent", () => {
  assert.ok(atomicClaimMigration.includes("v_status <> 'deleting'"));
  assert.ok(atomicClaimMigration.includes("AND status = 'deleting'"));
  assert.ok(atomicClaimMigration.includes("AND v_status = 'fulfilled'"));
  assert.ok(atomicClaimMigration.includes("SET expires_at = NULL"));
  assert.ok(atomicClaimMigration.includes("AND v_token_hash IS NOT NULL"));
  assert.ok(!atomicClaimMigration.includes("SET token_hash = NULL"));
});

test("database regression suite covers review-state refusal, stale release, Auth deletion and finalization", () => {
  for (const marker of [
    "under administrative review cannot be claimed",
    "approved request cannot be claimed",
    "rejected request cannot be claimed",
    "expired token cannot claim",
    "stale claim timestamp cannot release",
    "Auth foreign key proves the user was deleted",
    "Finalization remains idempotent after fulfilled",
  ]) assert.ok(atomicClaimSqlTest.includes(marker), `Missing SQL regression: ${marker}`);
  assert.ok(finalizationSqlTest.includes("claim_account_deletion_request"));
  assert.ok(finalizationSqlTest.includes("The request enters deleting before the Auth user is removed"));
});


test("a successful Auth response is verified through the retained FK before success finalization", () => {
  const authSuccessBranchAt = confirmation.indexOf("A successful Auth response is not enough to report deletion success");
  const fkVerificationAt = confirmation.indexOf('.select("user_id, status")', authSuccessBranchAt);
  const detachedGuardAt = confirmation.indexOf('data.user_id === null && data.status === "deleting"', fkVerificationAt);
  const finalizationAt = confirmation.indexOf('"complete_account_deletion_request"');
  assert.ok(authSuccessBranchAt >= 0 && fkVerificationAt > authSuccessBranchAt);
  assert.ok(detachedGuardAt > fkVerificationAt && finalizationAt > detachedGuardAt);
  assert.ok(confirmation.includes('status=verification-pending'));
});

test("pgTAP review-state trigger test checks the SQLSTATE without treating it as an error message", () => {
  assert.match(atomicClaimSqlTest, /RESET ROLE;\s*SELECT throws_ok\([\s\S]*?'P0001',\s*NULL,\s*'An in-progress deletion cannot be moved into administrative review'/);
  assert.ok(finalizationSqlTest.includes("pg_catalog.now(),\n  pg_catalog.now(),\n  NULL\n);"));
});


test("a recovered claim can be safely released after a definitive Auth error when its heartbeat remains healthy", () => {
  const authErrorAt = confirmation.indexOf('if (authDeleteErrorCode || authDeleteThrew)');
  const verifyAt = confirmation.indexOf('.select("user_id")', authErrorAt);
  const releaseAt = confirmation.indexOf('await releaseConfirmationClaim()', verifyAt);
  assert.ok(authErrorAt >= 0 && verifyAt > authErrorAt && releaseAt > verifyAt);
  assert.match(confirmation, /if \(authDeleteThrew \|\| heartbeatFailed\) \{/);
  assert.doesNotMatch(confirmation, /if \(authDeleteThrew \|\| heartbeatFailed \|\| claimWasRecovered\)/);
  assert.ok(confirmation.includes('claimWasRecovered = true'));
});

test("account deletion setup guidance is Hosted-only", () => {
  assert.doesNotMatch(deletionRequestPage, /Supabase Local/);
  assert.ok(!deletionRequestPage.includes("đang xử lý xóa tài khoản") || deletionRequestPage.includes("deleting"));
});
