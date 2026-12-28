function requireResponse(response, expectedStatuses, label) {
  if (!response || !response.headers || !expectedStatuses.includes(response.status)) {
    const received = response && Number.isInteger(response.status) ? response.status : "invalid response";
    throw new Error(`${label}: unexpected HTTP ${received}`);
  }
}

export function assertGlobalSecurityHeaders(response) {
  requireResponse(response, [200], "/");

  const exactHeaders = [
    ["x-content-type-options", "nosniff"],
    ["x-frame-options", "DENY"],
    ["referrer-policy", "strict-origin-when-cross-origin"],
  ];
  for (const [name, expected] of exactHeaders) {
    const actual = response.headers.get(name);
    if (!actual || actual.trim().toLowerCase() !== expected.toLowerCase()) {
      throw new Error(`/: ${name} expected ${expected}, received ${actual ?? "missing"}`);
    }
  }

  const permissions = new Set((response.headers.get("permissions-policy") ?? "")
    .split(",").map((part) => part.trim().toLowerCase()).filter(Boolean));
  for (const directive of ["camera=()", "microphone=()", "geolocation=()", "payment=()"]) {
    if (!permissions.has(directive)) {
      throw new Error(`/: Permissions-Policy is missing ${directive}`);
    }
  }

  const csp = response.headers.get("content-security-policy-report-only") ?? "";
  const directives = new Set(csp.toLowerCase().split(";")
    .map((part) => part.trim().split(/\s+/, 1)[0]).filter(Boolean));
  for (const directive of ["default-src", "base-uri", "form-action", "frame-ancestors", "object-src", "connect-src"]) {
    if (!directives.has(directive)) {
      throw new Error(`/: Content-Security-Policy-Report-Only is missing ${directive}`);
    }
  }
  if (response.headers.has("content-security-policy")) {
    throw new Error("/: enforcing Content-Security-Policy is not enabled by this report-only smoke gate.");
  }
  if (response.headers.has("x-powered-by")) {
    throw new Error("/: X-Powered-By must not be exposed.");
  }
}

export function assertInvitationPrivacyHeaders(response) {
  requireResponse(response, [200, 307, 308], "/workspace-invitations/accept");

  const referrer = response.headers.get("referrer-policy") ?? "";
  if (referrer.trim().toLowerCase() !== "no-referrer") {
    throw new Error(`/workspace-invitations/accept: expected Referrer-Policy no-referrer, received ${referrer || "missing"}`);
  }

  const cache = new Set((response.headers.get("cache-control") ?? "")
    .toLowerCase().split(",").map((part) => part.trim()).filter(Boolean));
  if (!cache.has("private") || !cache.has("no-store")) {
    throw new Error(`/workspace-invitations/accept: Cache-Control must include private and no-store, received ${[...cache].join(", ") || "missing"}`);
  }

  const robots = new Set((response.headers.get("x-robots-tag") ?? "")
    .toLowerCase().split(",").map((part) => part.trim()).filter(Boolean));
  for (const directive of ["noindex", "nofollow", "noarchive"]) {
    if (!robots.has(directive)) {
      throw new Error(`/workspace-invitations/accept: X-Robots-Tag is missing ${directive}`);
    }
  }
}