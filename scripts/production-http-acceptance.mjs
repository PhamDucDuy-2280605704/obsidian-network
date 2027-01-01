import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  canonicalProtectedTarget,
  safeSameOriginLocation,
} from "./lib/production-readiness.mjs";

const DEFAULT_BASE_URL = "https://obsidian-network-two.vercel.app";
const baseUrl = new URL(process.env.OBSIDIAN_BASE_URL ?? DEFAULT_BASE_URL);

function logPass(message) {
  process.stdout.write(`PASS ${message}\n`);
}

function logFail(message) {
  process.stderr.write(`FAIL ${message}\n`);
}

async function get(pathname) {
  const url = new URL(pathname, baseUrl);
  return fetch(url, {
    method: "GET",
    redirect: "manual",
    headers: { accept: "text/html,application/xhtml+xml" },
    signal: AbortSignal.timeout(20_000),
  });
}

function hasHtml(response) {
  return (response.headers.get("content-type") ?? "").toLowerCase().includes("text/html");
}

async function expectPublicHtml(pathname, checks, options = {}) {
  try {
    const response = await get(pathname);
    assert.equal(response.status, options.expectedStatus ?? 200, `HTTP ${response.status}`);
    assert.ok(hasHtml(response), `expected HTML, got ${response.headers.get("content-type") ?? "no content-type"}`);

    if (options.skipLink) {
      const html = await response.text();
      assert.match(html, /href=["']#main-content["']/i, "skip link missing");
      assert.match(html, /id=["']main-content["']/i, "main-content target missing");
      logPass(`${pathname} -> ${response.status} HTML`);
      logPass(`${pathname}: skip link and main-content target present`);
    } else {
      logPass(`${pathname} -> ${response.status} HTML`);
    }
  } catch (error) {
    checks.failures += 1;
    logFail(`${pathname}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function expectRedirect(pathname, expectedPathname, checks, label = pathname) {
  try {
    const response = await get(pathname);
    assert.equal(response.status, 308, `expected canonical HTTP 308, received ${response.status}`);
    const location = safeSameOriginLocation(response.headers.get("location"), baseUrl);
    assert.ok(location, "redirect Location is missing or leaves the Production origin");
    assert.equal(location.pathname, expectedPathname, `unexpected canonical target ${location.pathname}`);
    logPass(`${label} -> ${response.status} ${location.pathname}`);
  } catch (error) {
    checks.failures += 1;
    logFail(`${label}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function expectProtectedLogin(pathname, checks, options = {}) {
  try {
    let requestedPath = pathname;
    let response = await get(requestedPath);
    const expectedCanonical = canonicalProtectedTarget(pathname);

    // Legacy plural Workspace URLs are intentionally canonicalized before auth.
    // A 308 is acceptable only when it stays on this origin and points to the
    // exact singular route; the canonical route must then enforce authentication.
    if (response.status === 308 && expectedCanonical) {
      const location = safeSameOriginLocation(response.headers.get("location"), baseUrl);
      assert.ok(location, "canonical redirect is missing or leaves the Production origin");
      assert.equal(location.pathname, expectedCanonical, `unexpected canonical path ${location.pathname}`);
      if (new URL(pathname, baseUrl).search) {
        assert.equal(location.search, new URL(pathname, baseUrl).search, "canonical redirect dropped the query string");
      }
      logPass(`${pathname}: canonical redirect -> ${location.pathname}`);
      requestedPath = `${location.pathname}${location.search}`;
      response = await get(requestedPath);
    }

    assert.ok(
      [302, 303, 307, 308].includes(response.status),
      `unauthenticated route did not redirect to login; received HTTP ${response.status}`,
    );
    const location = safeSameOriginLocation(response.headers.get("location"), baseUrl);
    assert.ok(location, "login redirect Location is missing or leaves the Production origin");
    assert.equal(location.pathname, options.loginPath ?? "/login", `redirected to ${location.pathname}`);
    if (options.expectedNext !== undefined) {
      assert.equal(
        location.searchParams.get("next"),
        options.expectedNext,
        "login redirect dropped or changed the protected destination",
      );
    }
    logPass(`${pathname}: unauthenticated access redirects to ${location.pathname}`);
  } catch (error) {
    checks.failures += 1;
    logFail(`${pathname}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function expectSecurityHeaders(checks) {
  try {
    const response = await get("/");
    const expected = [
      ["x-content-type-options", "nosniff"],
      ["x-frame-options", "DENY"],
      ["referrer-policy", "strict-origin-when-cross-origin"],
    ];
    for (const [name, value] of expected) {
      assert.equal(response.headers.get(name)?.toLowerCase(), value.toLowerCase(), `${name} mismatch`);
    }
    assert.ok(response.headers.get("permissions-policy"), "Permissions-Policy is missing");
    const csp = response.headers.get("content-security-policy-report-only") ?? "";
    for (const directive of ["default-src", "base-uri", "form-action", "frame-ancestors", "object-src", "connect-src"]) {
      assert.ok(csp.toLowerCase().includes(directive), `CSP Report-Only is missing ${directive}`);
    }
    logPass("global security headers and CSP Report-Only directives");
  } catch (error) {
    checks.failures += 1;
    logFail(`global security headers: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function expectInvitationPrivacy(checks) {
  try {
    const response = await get("/workspace-invitations/accept");
    assert.equal(response.headers.get("referrer-policy")?.toLowerCase(), "no-referrer");
    assert.match(response.headers.get("cache-control") ?? "", /private/i);
    assert.match(response.headers.get("cache-control") ?? "", /no-store/i);
    assert.match(response.headers.get("x-robots-tag") ?? "", /noindex/i);
    assert.match(response.headers.get("x-robots-tag") ?? "", /nofollow/i);
    logPass("Invitation accept route privacy/cache/index headers");
  } catch (error) {
    checks.failures += 1;
    logFail(`Invitation accept route privacy headers: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function expectNotFound(checks) {
  try {
    const pathname = `/__obsidian-production-acceptance-not-found-${Date.now()}__`;
    const response = await get(pathname);
    assert.equal(response.status, 404, `expected HTTP 404, received ${response.status}`);
    logPass("unknown route -> 404");
  } catch (error) {
    checks.failures += 1;
    logFail(`unknown route: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function main() {
  const checks = { failures: 0 };
  const checkCanonicalRedirect = (pathname, expectedPathname) => expectRedirect(pathname, expectedPathname, checks);
  const checkNotFound = () => expectNotFound(checks);
  assert.equal(baseUrl.protocol, "https:", "Production base URL must use HTTPS");
  assert.equal(baseUrl.username, "", "Base URL must not contain credentials");
  assert.equal(baseUrl.password, "", "Base URL must not contain credentials");

  process.stdout.write(`Production HTTP acceptance target: ${baseUrl.origin}\n`);
  await expectPublicHtml("/", checks, { skipLink: true });
  await expectSecurityHeaders(checks);
  await expectPublicHtml("/login", checks, { skipLink: true });
  for (const pathname of [
    "/register",
    "/forgot-password",
    "/reset-password",
    "/verify-email",
    "/privacy-policy",
    "/terms-of-use",
  ]) {
    await expectPublicHtml(pathname, checks);
  }

  await checkCanonicalRedirect("/dashboard", "/overview");
  await checkCanonicalRedirect("/account/profile", "/profile");

  for (const pathname of [
    "/overview",
    "/profile",
    "/workspace",
    "/workspaces",
    "/notifications",
    "/account/deletion-request",
  ]) {
    await expectProtectedLogin(pathname, checks);
  }
  const workspaceProjectsPath = "/workspaces/e0e385cc-5621-44b7-b7fb-afc1c6391448/projects";
  const workspaceProjectBoardPath = `${workspaceProjectsPath}/00000000-0000-4000-8000-000000000001`;
  await expectProtectedLogin(workspaceProjectsPath, checks, { expectedNext: "/workspace/e0e385cc-5621-44b7-b7fb-afc1c6391448/projects" });
  await expectProtectedLogin(workspaceProjectBoardPath, checks, { expectedNext: "/workspace/e0e385cc-5621-44b7-b7fb-afc1c6391448/projects/00000000-0000-4000-8000-000000000001" });
  await expectProtectedLogin("/admin/notifications", checks, { loginPath: "/admin/login" });
  await expectProtectedLogin(
    "/workspace-invitations/accept?token=invalid-short-token",
    checks,
    { expectedNext: "/workspace-invitations/accept?token=invalid-short-token" },
  );
  await expectInvitationPrivacy(checks);
  await checkNotFound();

  if (checks.failures > 0) {
    process.stderr.write(`\nPRODUCTION HTTP ACCEPTANCE FAILED: ${checks.failures} issue(s).\n`);
    process.exitCode = 1;
    return;
  }
  process.stdout.write("\nPRODUCTION HTTP ACCEPTANCE PASSED.\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => {
    process.stderr.write(`\nPRODUCTION HTTP ACCEPTANCE FAILED: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
