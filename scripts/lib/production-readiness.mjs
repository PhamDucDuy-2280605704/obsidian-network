const REQUIRED_GLOBAL_HEADERS = [
  ["x-content-type-options", (value) => value.toLowerCase() === "nosniff", "X-Content-Type-Options must be nosniff"],
  ["x-frame-options", (value) => value.toUpperCase() === "DENY", "X-Frame-Options must be DENY"],
  ["referrer-policy", (value) => value.toLowerCase() === "strict-origin-when-cross-origin", "Referrer-Policy must be strict-origin-when-cross-origin on public pages"],
  ["permissions-policy", (value) => ["camera=()", "microphone=()", "geolocation=()"].every((part) => value.toLowerCase().includes(part)), "Permissions-Policy must disable camera, microphone and geolocation"],
];

export function normalizeBaseUrl(value) {
  const url = new URL(value);
  if (url.username || url.password || url.search || url.hash) {
    throw new TypeError("Base URL cannot contain credentials, query or fragment.");
  }
  const local = ["localhost", ("127" + "." + "0" + "." + "0" + "." + "1"), "::1"].includes(url.hostname);
  if (!local && url.protocol !== "https:") {
    throw new TypeError("Production acceptance requires an HTTPS base URL.");
  }
  if (local && !["http:", "https:"].includes(url.protocol)) {
    throw new TypeError("Local base URL must use HTTP or HTTPS.");
  }
  return url.origin;
}

export function auditGlobalSecurityHeaders(headers) {
  const problems = [];
  const warnings = [];

  for (const [name, predicate, message] of REQUIRED_GLOBAL_HEADERS) {
    const value = headers.get(name);
    if (!value || !predicate(value)) problems.push(message);
  }

  const csp = headers.get("content-security-policy-report-only") ?? "";
  for (const directive of ["default-src 'self'", "object-src 'none'", "frame-ancestors 'none'"]) {
    if (!csp.includes(directive)) problems.push(`CSP Report-Only is missing ${directive}.`);
  }
  if (headers.has("content-security-policy")) {
    warnings.push("An enforcing Content-Security-Policy header is present; review before assuming Report-Only behavior.");
  }
  if (!headers.get("strict-transport-security")) {
    warnings.push("Strict-Transport-Security was not observed in this response.");
  }
  if (headers.has("x-powered-by")) {
    warnings.push("X-Powered-By is exposed.");
  }

  return { problems, warnings };
}

export function auditInvitationPrivacyHeaders(headers) {
  const problems = [];
  const referrerPolicy = (headers.get("referrer-policy") ?? "").toLowerCase();
  const cacheControl = (headers.get("cache-control") ?? "").toLowerCase();
  const robots = (headers.get("x-robots-tag") ?? "").toLowerCase();

  if (referrerPolicy !== "no-referrer") problems.push("Invitation accept route must use Referrer-Policy: no-referrer.");
  if (!cacheControl.includes("private") || !cacheControl.includes("no-store")) {
    problems.push("Invitation accept route must use private, no-store cache controls.");
  }
  if (!robots.includes("noindex") || !robots.includes("nofollow")) {
    problems.push("Invitation accept route must be noindex and nofollow.");
  }
  return problems;
}


export function canonicalProtectedTarget(pathname) {
  if (pathname === "/workspaces") return "/workspace";
  const legacyWorkspaceDetail = pathname.match(/^\/workspaces\/([^/]+)(\/.*[^/])?\/?$/);
  if (legacyWorkspaceDetail) return `/workspace/${legacyWorkspaceDetail[1]}${legacyWorkspaceDetail[2] ?? ""}`;
  return null;
}

export function safeSameOriginLocation(location, base) {
  if (!location) return null;
  try {
    const baseURL = base instanceof URL ? base : new URL(base);
    const target = new URL(location, baseURL);
    if (target.origin !== baseURL.origin) return null;
    return target;
  } catch {
    return null;
  }
}

export function redirectMatches(status, location, baseUrl, expectedPath, allowedStatuses = [307, 308]) {
  if (!allowedStatuses.includes(status) || !location) return false;
  try {
    const base = new URL(baseUrl);
    const target = new URL(location, base);
    return target.origin === base.origin && target.pathname === expectedPath;
  } catch {
    return false;
  }
}

export function protectedResponseMatches({ status, location, body = "", baseUrl, expectedPath = "/login" }) {
  if (redirectMatches(status, location, baseUrl, expectedPath, [307, 308])) return true;
  if (status !== 200) return false;
  const escapedPath = expectedPath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const flight = new RegExp(`NEXT_REDIRECT;(?:push|replace);${escapedPath}(?:[?;\"]|$)`, "i");
  const meta = new RegExp(`url=${escapedPath}(?:[?&;\"'])`, "i");
  return flight.test(body) || meta.test(body);
}

export function htmlHasSkipTarget(html) {
  return /href=["']#main-content["']/.test(html)
    && /id=["']main-content["']/.test(html)
    && /skip-link/.test(html);
}

export function invitationRouteIsProtectedOrRendered(status, location, body, baseUrl) {
  if (status === 200 && body.length > 100) return true;
  return redirectMatches(status, location, baseUrl, "/login", [307, 308]);
}
