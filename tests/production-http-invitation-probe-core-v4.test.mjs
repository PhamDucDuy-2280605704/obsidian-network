import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { canonicalProtectedTarget, safeSameOriginLocation } from "../scripts/production-http-acceptance.mjs";

const httpPath = new URL("../scripts/production-http-acceptance.mjs", import.meta.url);

test("Production HTTP acceptance probes a malformed invitation without mutation", async () => {
  const source = await readFile(httpPath, "utf8");
  const path = "/workspace-invitations/accept?token=invalid-short-token";
  assert.ok(source.includes(`"${path}"`), "invalid-token invitation route probe is missing");
  assert.ok(source.includes(`{ expectedNext: "${path}" }`), "probe does not check the complete login next value");
  assert.match(source, /location\.searchParams\.get\("next"\)/);
  assert.match(source, /method: "GET"/);
  assert.match(source, /redirect: "manual"/);
  assert.doesNotMatch(source, /\.post\(|\.insert\(|\.delete\(|admin\.deleteUser/);
});

test("login redirect next validation uses same-origin URL parsing", () => {
  const base = new URL("https://obsidian-network-two.vercel.app");
  const location = safeSameOriginLocation("/login?next=%2Fworkspace-invitations%2Faccept%3Ftoken%3Dinvalid-short-token", base);
  assert.ok(location);
  assert.equal(location.origin, base.origin);
  assert.equal(location.searchParams.get("next"), "/workspace-invitations/accept?token=invalid-short-token");
  assert.equal(safeSameOriginLocation("https://evil.example/login?next=x", base), null);
  assert.equal(canonicalProtectedTarget("/workspaces"), "/workspace");
});
