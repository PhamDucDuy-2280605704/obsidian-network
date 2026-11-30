const CALLBACK_DESTINATIONS = new Set([
  "/verify-email",
  "/reset-password",
]);

export function safeInternalPath(
  candidate: string | null | undefined,
  fallback = "/workspaces",
): string {
  if (!candidate || !candidate.startsWith("/") || candidate.startsWith("//")) return fallback;
  if (candidate.includes("\\") || candidate.includes("://")) return fallback;

  try {
    const base = "https://obsidian-network.invalid";
    const parsed = new URL(candidate, base);
    if (parsed.origin !== base || !parsed.pathname.startsWith("/")) return fallback;
    if (["/login", "/register", "/auth/callback"].includes(parsed.pathname)) return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export function safeAuthCallbackPath(candidate: string | null | undefined): string {
  const path = safeInternalPath(candidate, "/verify-email");
  return CALLBACK_DESTINATIONS.has(path) ? path : "/verify-email";
}
