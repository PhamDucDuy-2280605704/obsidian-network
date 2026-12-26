import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const pagePath = new URL("../src/app/workspace-invitations/accept/page.tsx", import.meta.url);
const proxyPath = new URL("../src/proxy.ts", import.meta.url);

test("malformed Workspace invitation tokens are rejected before Supabase/Auth access", async () => {
  const source = await readFile(pagePath, "utf8");
  assert.match(source, /token\.length\s*>=\s*32/);
  assert.match(source, /token\.length\s*<=\s*128/);
  assert.match(source, /\^\[A-Za-z0-9_-\]\+\$/);
  assert.match(source, /if\s*\(!validToken\)/);

  const guardIndex = source.indexOf("if (!validToken)");
  const configIndex = source.indexOf("if (!isSupabaseConfigured())");
  const clientIndex = source.indexOf("const supabase = await createSupabaseServerClient()");
  const authIndex = source.indexOf("supabase.auth.getUser()");
  assert.ok(guardIndex >= 0, "invalid-token guard is missing");
  assert.ok(configIndex > guardIndex, "Supabase configuration is checked before invalid-token rejection");
  assert.ok(clientIndex > guardIndex, "Supabase client is created before invalid-token rejection");
  assert.ok(authIndex > guardIndex, "Auth is queried before invalid-token rejection");
  assert.ok(configIndex > 0 && clientIndex > configIndex && authIndex > clientIndex);

  const invalidBranch = source.slice(guardIndex, configIndex);
  assert.match(invalidBranch, /Liên kết lời mời không hợp lệ/);
  assert.match(invalidBranch, /href="\/login"/);
  assert.doesNotMatch(invalidBranch, /<form|acceptWorkspaceInvitationAction/);
});

test("Workspace invitation acceptance remains behind User Portal authentication and preserves the complete next path", async () => {
  const proxy = await readFile(proxyPath, "utf8");
  assert.match(proxy, /pathname === "\/workspace-invitations\/accept"/);
  assert.match(proxy, /if \(userProtectedRoute\)/);
  assert.match(proxy, /const next = `\$\{pathname\}\$\{search\}`/);
  assert.match(proxy, /return nextWithCookies\(request, response, `\/login\?next=\$\{encodeURIComponent\(next\)\}`\)/);
});
