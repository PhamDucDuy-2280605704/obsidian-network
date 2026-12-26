import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => readFile(path.join(root, file), "utf8");

test("Admin login puts request-time connection and searchParams below Suspense", async () => {
  const page = await read("src/app/admin/login/page.tsx");
  assert.match(page, /import \{ Suspense \} from "react"/);
  assert.match(page, /export default function AdminLoginPage\(/);
  assert.doesNotMatch(page, /export default async function AdminLoginPage\(/);
  assert.match(page, /<Suspense fallback=\{<AdminLoginFallback \/>\}>[\s\S]*<AdminLoginContent searchParams=\{searchParams\} \/>[\s\S]*<\/Suspense>/);
  assert.match(page, /async function AdminLoginContent\(/);
  assert.match(page, /async function AdminLoginContent\([\s\S]*?await connection\(\);[\s\S]*?await searchParams/);
});

test("Admin browser form calls the server API and does not create an Admin GoTrue browser client", async () => {
  const form = await read("src/components/admin/admin-login-form.tsx");
  assert.match(form, /fetch\("\/api\/admin\/auth\/login"/);
  assert.match(form, /credentials:\s*"same-origin"/);
  assert.doesNotMatch(form, /createSupabaseAdminBrowserClient/);
});

test("Browser Supabase client is the single User Portal singleton", async () => {
  const client = await read("src/lib/supabase/client.ts");
  assert.match(client, /createSupabaseBrowserClient\(\)/);
  assert.match(client, /USER_AUTH_COOKIE/);
  assert.match(client, /isSingleton:\s*true/);
  assert.doesNotMatch(client, /ADMIN_AUTH_COOKIE|createSupabaseAdminBrowserClient|isSingleton:\s*false/);
});
