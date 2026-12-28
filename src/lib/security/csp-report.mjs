const MAX_FIELD_LENGTH = 240;
const DEDUPE_WINDOW_MS = 5 * 60 * 1000;
const LOG_WINDOW_MS = 60 * 1000;
const DEFAULT_MAX_LOGS_PER_WINDOW = 20;
const DEFAULT_MAX_DEDUPE_ENTRIES = 512;

export const MAX_CSP_REPORT_BYTES = 16 * 1024;

/**
 * Resolve the absolute Reporting API endpoint only for Vercel Production.
 * Preview/local reports must never be sent to the Production domain.
 * @param {{vercelEnv?: string, vercelProjectProductionUrl?: string, workspaceAppUrl?: string}} options
 * @returns {string|null}
 */
export function resolveCspReportingEndpoint({
  vercelEnv,
  vercelProjectProductionUrl,
  workspaceAppUrl,
} = {}) {
  if (vercelEnv !== "production") return null;
  const configuredOrigin = vercelProjectProductionUrl || workspaceAppUrl;
  if (typeof configuredOrigin !== "string" || !configuredOrigin.trim()) return null;

  try {
    const candidate = configuredOrigin.trim().includes("://") ? configuredOrigin.trim() : `https://${configuredOrigin.trim()}`;
    if (candidate.includes("?") || candidate.includes("#")) return null;
    const url = new URL(candidate);
    const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    const isIpLiteral = hostname.includes(":") || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname);
    const isReservedHost = ["localhost", "local", "internal", "test", "invalid", "example"]
      .some((suffix) => hostname === suffix || hostname.endsWith(`.${suffix}`));
    if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash
      || isIpLiteral || !hostname.includes(".") || isReservedHost) {
      return null;
    }
    return `${url.origin}/api/security/csp-report`;
  } catch {
    return null;
  }
}

const SPECIAL_RESOURCE_VALUES = new Set([
  "inline",
  "eval",
  "wasm-eval",
  "self",
  "data:",
  "blob:",
  "none",
]);

function cleanString(value, maxLength = MAX_FIELD_LENGTH) {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  if (!cleaned) return null;
  return cleaned.slice(0, maxLength);
}

function isSensitivePathSegment(segment) {
  const decoded = (() => {
    try { return decodeURIComponent(segment); } catch { return segment; }
  })();
  const safeDecoded = decoded.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 160);
  const extensionMatch = safeDecoded.match(/^(.*?)(\.[A-Za-z0-9]{1,10})?$/);
  const stem = extensionMatch?.[1] ?? safeDecoded;
  const extension = extensionMatch?.[2] ?? "";
  const sensitive = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(stem)
    || /^[A-Za-z0-9_-]{32,}$/.test(stem);
  return sensitive || safeDecoded.includes("@") ? `[redacted]${extension}` : safeDecoded.slice(0, 80);
}

function redactPath(pathname) {
  return pathname.split("/")
    .map((segment) => isSensitivePathSegment(segment))
    .join("/")
    .slice(0, 512);
}

function safeResourceUri(value) {
  const cleaned = cleanString(value, 2048);
  if (!cleaned) return null;
  const lower = cleaned.toLowerCase();
  if (SPECIAL_RESOURCE_VALUES.has(lower)) return lower;

  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === "data:") return "data:";
    if (parsed.protocol === "blob:") return "blob:";
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return `${parsed.origin}${redactPath(parsed.pathname)}`;
    }
    // Preserve only the scheme for browser extensions and other non-web resources.
    return `${parsed.protocol}[redacted]`;
  } catch {
    // A relative or malformed URI is not useful enough to retain in telemetry.
    return null;
  }
}

function numberOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = typeof value === "number" ? value : Number(value);
  return Number.isSafeInteger(number) && number >= 0 && number <= 1_000_000 ? number : null;
}

function asRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value
    : null;
}

function extractReportBodies(payload) {
  if (Array.isArray(payload)) {
    return payload
      .filter((entry) => entry && typeof entry === "object" && entry.type === "csp-violation")
      .map((entry) => asRecord(entry.body))
      .filter(Boolean);
  }

  const record = asRecord(payload);
  if (!record) return [];

  const legacy = asRecord(record["csp-report"]);
  if (legacy) return [legacy];

  if (record.type === "csp-violation") {
    const body = asRecord(record.body);
    return body ? [body] : [];
  }

  return [record];
}

/**
 * Convert legacy CSP reports and Reporting API reports into a small allow-listed,
 * privacy-filtered structure. Query strings, fragments, UUID path segments,
 * long opaque path tokens, samples, referrers and user-agent data are discarded.
 * @param {unknown} payload
 * @returns {Array<{
 *  document: string|null, blocked: string|null, source: string|null,
 *  violatedDirective: string|null, effectiveDirective: string|null,
 *  disposition: string|null, statusCode: number|null,
 *  lineNumber: number|null, columnNumber: number|null
 * }>}
 */
export function normalizeCspReportPayload(payload) {
  return extractReportBodies(payload).map((body) => ({
    document: safeResourceUri(body["document-uri"] ?? body.documentURL ?? body.documentUri),
    blocked: safeResourceUri(body["blocked-uri"] ?? body.blockedURL ?? body.blockedUri),
    source: safeResourceUri(body["source-file"] ?? body.sourceFile),
    violatedDirective: cleanString(body["violated-directive"] ?? body.violatedDirective),
    effectiveDirective: cleanString(body["effective-directive"] ?? body.effectiveDirective),
    disposition: cleanString(body.disposition, 40),
    statusCode: numberOrNull(body["status-code"] ?? body.statusCode),
    lineNumber: numberOrNull(body["line-number"] ?? body.lineNumber),
    columnNumber: numberOrNull(body["column-number"] ?? body.columnNumber),
  })).filter((report) => report.document || report.blocked || report.violatedDirective || report.effectiveDirective);
}

/**
 * Best-effort, per-process log suppression. It is not a distributed rate limiter
 * and must never be used as an authorization or abuse-prevention boundary.
 */
export function createCspReportLogGate({
  dedupeWindowMs = DEDUPE_WINDOW_MS,
  logWindowMs = LOG_WINDOW_MS,
  maxLogsPerWindow = DEFAULT_MAX_LOGS_PER_WINDOW,
  maxDedupeEntries = DEFAULT_MAX_DEDUPE_ENTRIES,
} = {}) {
  const recent = new Map();
  let windowStartedAt = 0;
  let logsInWindow = 0;

  return function shouldEmit(report, now = Date.now()) {
    if (now - windowStartedAt >= logWindowMs || now < windowStartedAt) {
      windowStartedAt = now;
      logsInWindow = 0;
    }
    if (logsInWindow >= maxLogsPerWindow) return false;

    const fingerprint = JSON.stringify([
      report.document,
      report.blocked,
      report.violatedDirective,
      report.effectiveDirective,
      report.disposition,
    ]);
    const lastSeenAt = recent.get(fingerprint);
    if (typeof lastSeenAt === "number" && now - lastSeenAt < dedupeWindowMs) return false;

    recent.set(fingerprint, now);
    for (const [key, timestamp] of recent) {
      if (now - timestamp >= dedupeWindowMs) recent.delete(key);
    }
    while (recent.size > maxDedupeEntries) {
      const oldestKey = recent.keys().next().value;
      if (oldestKey === undefined) break;
      recent.delete(oldestKey);
    }

    logsInWindow += 1;
    return true;
  };
}

export const shouldLogCspReport = createCspReportLogGate();

export function isSupportedCspReportContentType(contentType) {
  if (typeof contentType !== "string") return false;
  const mediaType = contentType.split(";", 1)[0].trim().toLowerCase();
  return mediaType === "application/csp-report"
    || mediaType === "application/reports+json"
    || mediaType === "application/json";
}
