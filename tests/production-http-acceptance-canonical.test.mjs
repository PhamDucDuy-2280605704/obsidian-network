import test from "node:test";
import assert from "node:assert/strict";
import { canonicalProtectedTarget, safeSameOriginLocation } from "../scripts/production-http-acceptance.mjs";

test("legacy plural Workspace route canonicalizes to singular route", () => {
  assert.equal(canonicalProtectedTarget("/workspaces"), "/workspace");
  assert.equal(canonicalProtectedTarget("/workspaces/123"), "/workspace/123");
  assert.equal(canonicalProtectedTarget("/workspace"), null);
});

test("redirect target is constrained to the Production origin", () => {
  const base = new URL("https://obsidian-network-two.vercel.app");
  assert.equal(
    safeSameOriginLocation("/workspace", base)?.href,
    "https://obsidian-network-two.vercel.app/workspace",
  );
  assert.equal(
    safeSameOriginLocation("https://attacker.example/workspace", base),
    null,
  );
});

test("canonical protected redirect cannot point to an unexpected path", () => {
  const base = new URL("https://obsidian-network-two.vercel.app");
  const location = safeSameOriginLocation("/login", base);
  assert.ok(location);
  assert.notEqual(location.pathname, canonicalProtectedTarget("/workspaces"));
});
