import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("Supabase SSR uses cookie-backed clients and validates server identity", async () => {
  const server = await read("src/lib/supabase/server.ts");
  const proxy = await read("src/proxy.ts");
  assert.match(server, /createServerClient/);
  assert.match(server, /await cookies\(\)/);
  assert.match(proxy, /getClaims\(\)/);
  assert.doesNotMatch(proxy, /getSession\(\)/);
});

test("Auth callback exchanges PKCE code and restricts redirect destinations", async () => {
  const callback = await read("src/app/auth/callback/route.ts");
  const redirects = await read("src/lib/auth/redirects.ts");
  assert.match(callback, /exchangeCodeForSession/);
  assert.match(redirects, /CALLBACK_DESTINATIONS/);
  assert.match(redirects, /startsWith\("\/\/"\)/);
});

test("signup metadata contains display name only and never grants client roles", async () => {
  const form = await read("src/components/auth/auth-form.tsx");
  assert.match(form, /signUp\(/);
  assert.match(form, /data:\s*\{\s*display_name:\s*displayName\s*\}/);
  assert.doesNotMatch(form, /data:\s*\{[^}]*role\s*:/s);
});

test("login, registration, recovery and reset forms call real Supabase Auth methods", async () => {
  const form = await read("src/components/auth/auth-form.tsx");
  for (const method of ["signInWithPassword", "signUp", "resend", "resetPasswordForEmail", "updateUser"]) {
    assert.ok(form.includes(method), `Auth form must call ${method}`);
  }
});

test("request-time Auth pages isolate cookies and searchParams behind Suspense", async () => {
  for (const route of [
    "src/app/login/page.tsx",
    "src/app/verify-email/page.tsx",
    "src/app/account/profile/page.tsx",
    "src/app/account/deletion-request/page.tsx",
  ]) {
    const source = await read(route);
    assert.match(source, /<Suspense/);
  }
});

test("private account routes validate the current user and use own-row queries", async () => {
  const profile = await read("src/app/account/profile/page.tsx");
  const deletion = await read("src/app/account/deletion-request/page.tsx");
  const actions = await read("src/app/actions/account.ts");
  assert.match(profile, /auth\.getUser\(\)/);
  assert.match(profile, /\.eq\("id", user\.id\)/);
  assert.match(deletion, /auth\.getUser\(\)/);
  assert.match(deletion, /\.eq\("user_id", user\.id\)/);
  assert.match(actions, /auth\.getUser\(\)/);
  assert.match(actions, /requestAccountDeletionAction/);
});

test("Auth migration enables RLS and limits profile and deletion-request access", async () => {
  const migrationDir = path.join(root, "supabase", "migrations");
  const names = await readdir(migrationDir);
  const migrationName = names.find((name) => name.endsWith("_profiles_and_account_deletion_requests.sql"));
  assert.ok(migrationName, "Module 2 migration must exist");
  const sql = await readFile(path.join(migrationDir, migrationName), "utf8");
  assert.match(sql, /alter table public\.profiles enable row level security/i);
  assert.match(sql, /alter table public\.account_deletion_requests enable row level security/i);
  assert.match(sql, /auth\.uid\(\)/i);
  assert.match(sql, /with check/i);
  assert.match(sql, /on delete set null/i);
  assert.match(sql, /one_open_per_user/i);
  assert.doesNotMatch(sql, /grant all .* to anon/i);
});

test("public environment example uses a publishable key placeholder only", async () => {
  const example = await read(".env.example");
  assert.match(example, /NEXT_PUBLIC_SUPABASE_URL=/);
  assert.match(example, /NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_REPLACE/);
  assert.doesNotMatch(example, /^NEXT_PUBLIC_.*(?:SERVICE_ROLE|SECRET|sb_secret_)=/im);
});

test("Module 2 compile guard: AuthForm imports and optional AuthShell children", async () => {
  for (const route of [
    "src/app/register/page.tsx",
    "src/app/forgot-password/page.tsx",
    "src/app/reset-password/page.tsx",
  ]) {
    const source = await read(route);
    assert.match(source, /import \{ AuthForm \} from "@\/components\/auth\/auth-form";/);
    assert.match(source, /<AuthForm mode=/);
  }

  const shell = await read("src/components/auth/auth-shell.tsx");
  assert.match(shell, /children\?: ReactNode/);
});

test("Module 2 migration defines and attaches the profile updated_at trigger safely", async () => {
  const migrationDir = path.join(root, "supabase", "migrations");
  const names = await readdir(migrationDir);
  const migrationName = names.find((name) => name.endsWith("_profiles_and_account_deletion_requests.sql"));
  assert.ok(migrationName);
  const sql = await readFile(path.join(migrationDir, migrationName), "utf8");
  const functionIndex = sql.indexOf("create or replace function public.set_profile_updated_at()");
  const revokeIndex = sql.indexOf("revoke all on function public.set_profile_updated_at()");
  const triggerIndex = sql.indexOf("create trigger profiles_set_updated_at");
  assert.ok(functionIndex >= 0, "updated_at trigger function must exist");
  assert.ok(revokeIndex > functionIndex, "function must be created before execution is revoked");
  assert.ok(triggerIndex > revokeIndex, "trigger must be attached after the function exists");
  assert.match(sql, /new\.updated_at := now\(\)/);
});

test("password recovery uses PASSWORD_RECOVERY event and does not expose reset form prematurely", async () => {
  const form = await read("src/components/auth/auth-form.tsx");
  const resetPage = await read("src/app/reset-password/page.tsx");

  assert.match(form, /onAuthStateChange/);
  assert.match(form, /PASSWORD_RECOVERY/);
  assert.match(form, /recoveryReady/);
  assert.match(form, /new URL\("\/reset-password", window\.location\.origin\)/);
  assert.match(resetPage, /status === "invalid"/);
  assert.match(resetPage, /<Suspense/);
});

test("Auth callback routes failed recovery links to reset-password and disables caching", async () => {
  const callback = await read("src/app/auth/callback/route.ts");

  assert.match(callback, /nextPath === "\/reset-password"/);
  assert.match(callback, /\/reset-password\?status=invalid/);
  assert.match(callback, /\/verify-email\?status=invalid/);
  assert.match(callback, /Cache-Control", "private, no-store"/);
});

test("profile update validates Unicode name length and confirms a row was updated", async () => {
  const actions = await read("src/app/actions/account.ts");

  assert.match(actions, /Array\.from\(displayName\)\.length > 80/);
  assert.match(actions, /\.select\("id"\)\s*\.maybeSingle\(\)/);
  assert.match(actions, /error \|\| !updatedProfile/);
});

test("deletion success feedback is backed by an active database request", async () => {
  const deletion = await read("src/app/account/deletion-request/page.tsx");

  assert.match(deletion, /!error && activeRequest && params\.status === "requested"/);
  assert.match(deletion, /!error && activeRequest && params\.status === "already-pending"/);
  assert.match(deletion, /\.eq\("user_id", user\.id\)/);
});

test("public Supabase config rejects non-publishable keys and insecure remote URLs", async () => {
  const env = await read("src/lib/supabase/env.ts");

  assert.match(env, /startsWith\("sb_publishable_"\)/);
  assert.match(env, /REPLACE\|PLACEHOLDER/i);
  assert.match(env, /parsed\.protocol !== "https:" && !isLocalHttp/);
  assert.match(env, /parsed\.username/);
  assert.match(env, /parsed\.password/);
});

test("protected route smoke test rejects arbitrary HTTP 200 responses", async () => {
  const smoke = await read("scripts/smoke-check.mjs");

  assert.match(smoke, /containsLoginRedirect/);
  assert.match(smoke, /Chưa cấu hình Supabase Local\./);
  assert.ok(smoke.includes("did not contain the Supabase setup notice or a streamed /login redirect"));
});

test("account forms submit their rendered user ID and reject stale-session actions", async () => {
  const actions = await read("src/app/actions/account.ts");
  const profile = await read("src/app/account/profile/page.tsx");
  const deletion = await read("src/app/account/deletion-request/page.tsx");

  assert.match(actions, /export async function signOutAction\(formData: FormData\)/);
  assert.match(actions, /export async function updateProfileAction\(formData: FormData\)/);
  assert.match(actions, /export async function requestAccountDeletionAction\(formData: FormData\)/);

  assert.equal(
    [...actions.matchAll(/formData\.get\("expected_user_id"\)\s*!==\s*user\.id/g)].length,
    3,
    "Sign out, profile update and deletion request must verify the rendered user ID",
  );

  const expectedUserField = /<input type="hidden" name="expected_user_id" value=\{user\.id\} \/>/g;
  assert.equal(
    [...profile.matchAll(expectedUserField)].length,
    1,
    "Profile update form must submit the rendered user ID",
  );
  // Đăng xuất dùng SignOutForm dùng chung (trong thanh điều hướng), vẫn phải gửi user ID đang hiển thị.
  const signOutForm = await read("src/components/auth/sign-out-form.tsx");
  assert.match(signOutForm, /<input type="hidden" name="expected_user_id" value=\{userId\} \/>/);
  assert.match(profile, /<PrivateTopbar current="account" userId=\{user\.id\}/);
  assert.equal(
    [...deletion.matchAll(expectedUserField)].length,
    1,
    "Deletion request form must submit the rendered user ID",
  );

  assert.match(profile, /status === "session-changed"/);
  assert.match(deletion, /status === "session-changed"/);
});

test("profile backfill migration creates missing Auth profiles without overwriting existing names", async () => {
  const migrationDir = path.join(root, "supabase", "migrations");
  const names = await readdir(migrationDir);
  const migrationNames = names.filter((name) => /^\d{14}_backfill_existing_user_profiles\.sql$/.test(name));

  assert.equal(migrationNames.length, 1, "Exactly one profile backfill migration must exist");

  const sql = await readFile(path.join(migrationDir, migrationNames[0]), "utf8");
  assert.match(sql, /insert into public\.profiles\s*\(\s*id\s*,\s*display_name\s*\)/i);
  assert.match(sql, /from auth\.users as u/i);
  assert.match(sql, /raw_user_meta_data\s*->>\s*'display_name'/i);
  assert.match(sql, /split_part\(coalesce\(u\.email,\s*''\),\s*'@',\s*1\)/i);
  assert.match(sql, /left\([\s\S]*?,\s*80\s*\)/i);
  assert.match(sql, /on conflict\s*\(id\)\s*do nothing/i);
  assert.ok(sql.includes("'Thành viên'"), "Migration must have a safe display-name fallback");
});

test("profile backfill SQL test simulates legacy rows without altering auth.users ownership", async () => {
  const sqlTest = await read("supabase/tests/obsidian_auth_profile_backfill.test.sql");

  assert.match(sqlTest, /select plan\(6\);/);
  assert.doesNotMatch(
    sqlTest,
    /alter\s+table\s+auth\.users\s+(?:disable|enable)\s+trigger/i,
    "The regression test must not require ownership of the Supabase-managed auth.users table",
  );
  assert.match(sqlTest, /delete from public\.profiles[\s\S]*90000000-0000-4000-8000-000000000003/i);
  assert.match(sqlTest, /update public\.profiles\s+set display_name = 'Keep Existing Name'/i);
  assert.match(sqlTest, /on conflict\s*\(id\)\s*do nothing/i);
});

test("Auth session-change feedback is readable Vietnamese and not mojibake", async () => {
  const profile = await read("src/app/account/profile/page.tsx");
  const deletion = await read("src/app/account/deletion-request/page.tsx");

  assert.match(profile, /Phiên đăng nhập đã thay đổi kể từ khi trang được tải/);
  assert.match(profile, /Thao tác chưa được thực hiện/);
  assert.match(deletion, /Phiên đăng nhập đã thay đổi kể từ khi trang được tải/);
  assert.match(deletion, /Yêu cầu chưa được gửi/);
  assert.doesNotMatch(`${profile}\n${deletion}`, /PhiÃ|Ä‘Äƒ|nháº­p|tÃ i khoáº£n/);
});


test("Display names use one Unicode code-point limit across registration and profile", async () => {
  const helperSource = await read("src/lib/account/display-name.ts");
  const typescript = (await import("node:module")).createRequire(import.meta.url)("typescript");
  const compiled = typescript.transpileModule(helperSource, {
    compilerOptions: { module: typescript.ModuleKind.ESNext, target: typescript.ScriptTarget.ES2022 },
  }).outputText;
  const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`;
  const helpers = await import(moduleUrl);

  assert.equal(helpers.DISPLAY_NAME_MAX_CHARACTERS, 80);
  assert.equal(helpers.normalizeDisplayName("  Obsidian  "), "Obsidian");
  assert.equal(helpers.countDisplayNameCharacters("😀".repeat(80)), 80);
  assert.equal(helpers.isValidDisplayName("😀".repeat(80)), true);
  assert.equal(helpers.isValidDisplayName("😀".repeat(81)), false);
  assert.equal(helpers.isValidDisplayName("   "), false);
  assert.equal(helpers.limitDisplayName("😀".repeat(81)), "😀".repeat(80));

  const input = await read("src/components/auth/display-name-input.tsx");
  const authForm = await read("src/components/auth/auth-form.tsx");
  const profile = await read("src/app/account/profile/page.tsx");
  const actions = await read("src/app/actions/account.ts");

  assert.match(input, /limitDisplayName\(nextValue\)/);
  assert.match(input, /countDisplayNameCharacters\(value\)/);
  assert.match(input, /aria-describedby=\{hintId\}/);
  assert.match(input, /const isComposing = useRef\(false\)/);
  assert.match(input, /isComposing\.current \? nextValue : limitDisplayName\(nextValue\)/);
  assert.match(input, /onCompositionStart/);
  assert.match(input, /onCompositionEnd=\{handleCompositionEnd\}/);
  assert.match(input, /maxLength=\{DISPLAY_NAME_MAX_CHARACTERS \* 2\}/);
  assert.match(authForm, /<DisplayNameInput \/>/);
  assert.match(authForm, /isValidDisplayName\(displayName\)/);
  assert.match(profile, /<DisplayNameInput defaultValue=\{profile\?\.display_name \?\? ""\} \/>/);
  assert.match(actions, /normalizeDisplayName\(rawDisplayName\)/);
  assert.match(actions, /Array\.from\(displayName\)\.length > 80/);
});
