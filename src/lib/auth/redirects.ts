const CALLBACK_DESTINATIONS = new Set([
  "/verify-email",
  "/reset-password",
  "/account/profile",
]);

export function safeInternalPath(
  candidate: string | null | undefined,
  fallback = "/account/profile",
): string {
  if (!candidate || !candidate.startsWith("/") || candidate.startsWith("//")) return fallback;
  if (candidate.includes("\\") || candidate.includes("://")) return fallback;

  try {
    const base = "https://obsidian-network.invalid";
    const parsed = new URL(candidate, base);
    if (parsed.origin !== base || !parsed.pathname.startsWith("/")) return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export function safeAuthCallbackPath(candidate: string | null | undefined): string {
  const path = safeInternalPath(candidate, "/account/profile");
  return CALLBACK_DESTINATIONS.has(path) ? path : "/account/profile";
}
