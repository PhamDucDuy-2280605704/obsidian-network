const LOCAL_HTTP_HOSTS = new Set(["localhost", "::1"]);

function normalizedHostname(url: URL): string {
  return url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
}

function isIpLiteral(hostname: string): boolean {
  // WHATWG URL normalizes IPv4 shorthand and IPv6 literals before this check.
  return hostname.includes(":") || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname);
}

function isPublicDnsHostname(hostname: string): boolean {
  if (isIpLiteral(hostname) || hostname.endsWith(".")) return false;
  if (!hostname.includes(".")) return false;
  if (["localhost", ".localhost", ".local", ".internal", ".corp", ".lan", ".home", ".arpa", ".onion", ".test", ".invalid", ".example"].some((suffix) =>
    hostname === suffix.replace(/^\./, "") || hostname.endsWith(suffix))) return false;

  const labels = hostname.split(".");
  const topLevelLabel = labels[labels.length - 1] ?? "";
  return hostname.length <= 253
    && /[a-z]/i.test(topLevelLabel)
    && labels.every((label) => label.length >= 1 && label.length <= 63
      && /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label));
}

/**
 * Resolve the one canonical application origin used by server-generated links.
 * Production requires an explicit HTTPS DNS hostname (not localhost or an IP
 * literal). Development may use localhost by default; plain HTTP is loopback-only.
 */
export function resolvePublicApplicationBaseUrl(
  configuredAppUrl: string | undefined = process.env.WORKSPACE_APP_URL,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): URL | null {
  const configured = configuredAppUrl?.trim();
  let baseUrl: URL;

  if (!configured) {
    if (nodeEnv === "production") return null;
    baseUrl = new URL("http://localhost:3000");
  } else {
    if (!/^https?:\/\//i.test(configured) || /\s/.test(configured) || configured.includes("?") || configured.includes("#")) return null;
    try { baseUrl = new URL(configured); } catch { return null; }
  }

  if (baseUrl.username || baseUrl.password || baseUrl.search || baseUrl.hash) return null;
  if (baseUrl.pathname !== "/") return null;

  const hostname = normalizedHostname(baseUrl);
  if (nodeEnv === "production") {
    if (baseUrl.protocol !== "https:" || !isPublicDnsHostname(hostname)) return null;
  } else if (baseUrl.protocol !== "https:" &&
    !(baseUrl.protocol === "http:" && LOCAL_HTTP_HOSTS.has(hostname))) {
    return null;
  }

  return new URL(baseUrl.origin);
}

/** Build a same-origin absolute URL from a trusted application-relative path. */
export function buildPublicApplicationUrl(
  path: string,
  configuredAppUrl: string | undefined = process.env.WORKSPACE_APP_URL,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): string | null {
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//") ||
    path.includes("\\") || path.includes("://")) return null;

  const baseUrl = resolvePublicApplicationBaseUrl(configuredAppUrl, nodeEnv);
  if (!baseUrl) return null;

  try {
    const result = new URL(path, baseUrl);
    if (result.origin !== baseUrl.origin) return null;
    return result.toString();
  } catch { return null; }
}
