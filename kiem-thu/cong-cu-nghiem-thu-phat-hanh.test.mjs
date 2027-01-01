import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  auditGlobalSecurityHeaders,
  canonicalProtectedTarget,
  auditInvitationPrivacyHeaders,
  htmlHasSkipTarget,
  normalizeBaseUrl,
  protectedResponseMatches,
  safeSameOriginLocation,
  redirectMatches,
} from "../scripts/lib/production-readiness.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

const goodGlobalHeaders = () => new Headers({
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=()",
  "content-security-policy-report-only": "default-src 'self'; object-src 'none'; frame-ancestors 'none'",
  "strict-transport-security": "max-age=31536000; includeSubDomains; preload",
});

test("production base URL rejects credentials, query strings and non-HTTPS public origins", () => {
  assert.equal(normalizeBaseUrl("https://example.com/path"), "https://example.com");
  assert.equal(normalizeBaseUrl("http://localhost:3000"), "http://localhost:3000");
  assert.throws(() => normalizeBaseUrl("http://example.com"), /HTTPS/);
  assert.throws(() => normalizeBaseUrl("https://user:pass@example.com"), /credentials/);
  assert.throws(() => normalizeBaseUrl("https://example.com/?token=secret"), /query/);
});

test("global header audit accepts the intended security baseline and flags missing controls", () => {
  assert.deepEqual(auditGlobalSecurityHeaders(goodGlobalHeaders()).problems, []);
  const headers = goodGlobalHeaders();
  headers.delete("content-security-policy-report-only");
  headers.set("x-frame-options", "SAMEORIGIN");
  const result = auditGlobalSecurityHeaders(headers);
  assert.ok(result.problems.some((item) => item.includes("CSP Report-Only")));
  assert.ok(result.problems.some((item) => item.includes("X-Frame-Options")));
});

test("invitation route privacy audit requires no-referrer, private no-store and noindex", () => {
  const valid = new Headers({
    "referrer-policy": "no-referrer",
    "cache-control": "private, no-store, max-age=0",
    "x-robots-tag": "noindex, nofollow, noarchive",
  });
  assert.deepEqual(auditInvitationPrivacyHeaders(valid), []);
  valid.delete("cache-control");
  assert.ok(auditInvitationPrivacyHeaders(valid).some((item) => item.includes("no-store")));
});

test("protected route checks accept only same-origin redirects to the expected login path", () => {
  assert.equal(redirectMatches(307, "/login?next=%2Fworkspaces", "https://example.com", "/login"), true);
  assert.equal(redirectMatches(307, "https://evil.example/login", "https://example.com", "/login"), false);
  assert.equal(redirectMatches(200, "/login", "https://example.com", "/login"), false);
  assert.equal(protectedResponseMatches({ status: 200, body: 'NEXT_REDIRECT;replace;/login?next=%2Fprofile', baseUrl: "https://example.com" }), true);
  assert.equal(protectedResponseMatches({ status: 200, body: "private account content", baseUrl: "https://example.com" }), false);
});

test("skip-link check requires both link and main focus target", () => {
  assert.equal(htmlHasSkipTarget('<a class="skip-link" href="#main-content">Skip</a><main id="main-content" tabindex="-1">'), true);
  assert.equal(htmlHasSkipTarget('<a href="#main-content">Skip</a><main id="main-content">'), false);
});

test("Production HTTP runner is GET-only and covers public, protected, canonical and 404 routes", async () => {
  const source = await read("scripts/production-http-acceptance.mjs");
  assert.match(source, /method:\s*["']GET["']/);
  assert.match(source, /redirect:\s*["']manual["']/);
  assert.match(source, /\/workspace-invitations\/accept\?token=invalid-short-token/);
  assert.match(source, /\/admin\/notifications/);
  assert.match(source, /const workspaceProjectsPath = "\/workspaces\/e0e385cc-5621-44b7-b7fb-afc1c6391448\/projects"/);
  assert.match(source, /expectProtectedLogin\(workspaceProjectsPath, checks, \{ expectedNext: "\/workspace\/e0e385cc-5621-44b7-b7fb-afc1c6391448\/projects" \}\)/);
  assert.match(source, /expectProtectedLogin\(workspaceProjectBoardPath, checks, \{ expectedNext: "\/workspace\/e0e385cc-5621-44b7-b7fb-afc1c6391448\/projects\/00000000-0000-4000-8000-000000000001" \}\)/);
  assert.match(source, /checkCanonicalRedirect\("\/dashboard", "\/overview"\)/);
  assert.match(source, /checkNotFound\(\)/);
  assert.doesNotMatch(source, /\.post\(|\.insert\(|\.delete\(|admin\.deleteUser/);
});

test("Browser acceptance is read-only, checks three viewports, keyboard focus and CSP Report-Only", async () => {
  const source = await read("scripts/browser-release-acceptance.mjs");
  assert.match(source, /390, height: 844/);
  assert.match(source, /768, height: 1024/);
  assert.match(source, /1440, height: 900/);
  assert.match(source, /securitypolicyviolation/);
  assert.match(source, /page\.keyboard\.press\("Tab"\)/);
  assert.match(source, /page\.keyboard\.press\("Enter"\)/);
  assert.match(source, /document\.documentElement\.scrollWidth/);
  assert.doesNotMatch(source, /\.fill\(|\.check\(|\.click\(|requestSubmit\(|admin\.deleteUser/);
});

test("Acceptance runbook separates automated PASS from manual/destructive NOT RUN gates", async () => {
  const doc = await read("docs/QUALITY-AND-ACCEPTANCE.md");
  for (const phrase of [
    "System Notifications",
    "Account Deletion",
    "tài khoản thử nghiệm",
    "NOT RUN",
    "CSP Report-Only",
    "Backup/restore drill",
    "Không chạy `supabase/tests/*.sql` lên Supabase Hosted",
  ]) assert.ok(doc.includes(phrase), `runbook is missing: ${phrase}`);
});


test("legacy plural Workspace routes, including Projects & Tasks, canonicalize to singular routes", async () => {
  assert.equal(canonicalProtectedTarget("/workspaces"), "/workspace");
  assert.equal(canonicalProtectedTarget("/workspaces/123"), "/workspace/123");
  assert.equal(canonicalProtectedTarget("/workspaces/123/"), "/workspace/123");
  assert.equal(canonicalProtectedTarget("/workspaces/123/projects"), "/workspace/123/projects");
  assert.equal(canonicalProtectedTarget("/workspaces/123/projects/456"), "/workspace/123/projects/456");
  assert.equal(canonicalProtectedTarget("/workspace"), null);

  const proxySource = await read("src/proxy.ts");
  assert.ok(proxySource.includes("const legacyWorkspaceDetail = pathname.match("));
  assert.ok(proxySource.includes("if (legacyWorkspaceDetail) return"));
  assert.doesNotMatch(proxySource, /pathname\.startsWith\("\/workspaces\/"\)\)\s*return/);
});

test("canonical redirect helper rejects cross-origin targets", () => {
  const base = new URL("https://obsidian-network-two.vercel.app");
  assert.equal(
    safeSameOriginLocation("/workspace", base)?.href,
    "https://obsidian-network-two.vercel.app/workspace",
  );
  assert.equal(safeSameOriginLocation("https://attacker.example/workspace", base), null);
  const wrongPath = safeSameOriginLocation("/login", base);
  assert.ok(wrongPath);
  assert.notEqual(wrongPath.pathname, canonicalProtectedTarget("/workspaces"));
});

test("Production HTTP runner probes malformed invitation without mutation and preserves next", async () => {
  const source = await read("scripts/production-http-acceptance.mjs");
  const path = "/workspace-invitations/accept?token=invalid-short-token";
  assert.ok(source.includes(`"${path}"`), "invalid-token invitation route probe is missing");
  assert.ok(source.includes(`{ expectedNext: "${path}" }`), "probe does not check complete login next value");
  assert.match(source, /location\.searchParams\.get\("next"\)/);
  assert.match(source, /method:\s*["']GET["']/);
  assert.match(source, /redirect:\s*["']manual["']/);
  assert.doesNotMatch(source, /\.post\(|\.insert\(|\.delete\(|admin\.deleteUser/);
});
