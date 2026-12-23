import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("email confirmation and callback use the User Portal PKCE cookie", async () => {
  for (const relativePath of [
    "src/app/auth/confirm/route.ts",
    "src/app/auth/callback/route.ts",
  ]) {
    const source = await read(relativePath);
    assert.match(source, /import \{ USER_AUTH_COOKIE \} from "@\/lib\/supabase\/session";/);
    assert.match(source, /cookieOptions:\s*\{\s*name:\s*USER_AUTH_COOKIE,/s);
    assert.match(source, /getAll\(\)\s*\{\s*return request\.cookies\.getAll\(\);/s);
    assert.match(source, /exchangeCodeForSession/);
  }
});

test("confirmation only logs safe error identifiers, never the auth token or code", async () => {
  const source = await read("src/app/auth/confirm/route.ts");
  assert.doesNotMatch(source, /console\.(?:log|error)\([^\n]*(?:tokenHash|requestUrl|searchParams)/);
  assert.match(source, /Cache-Control", "private, no-store"/);
});
