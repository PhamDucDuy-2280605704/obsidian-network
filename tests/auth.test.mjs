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