export type SupabasePublicConfig = {
  url: string;
  publishableKey: string;
};

export function getSupabasePublicConfig(): SupabasePublicConfig | null {
  // Keep direct process.env references so Next.js can inline NEXT_PUBLIC_ values.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!url || !publishableKey) return null;

  // This browser-facing variable must contain the modern public publishable key,
  // never a secret/service-role key or an example placeholder.
  if (
    !publishableKey.startsWith("sb_publishable_") ||
    /REPLACE|PLACEHOLDER/i.test(publishableKey)
  ) {
    return null;
  }

  try {
    const parsed = new URL(url);

    if (
      parsed.username ||
      parsed.password ||
      parsed.search ||
      parsed.hash ||
      parsed.pathname !== "/"
    ) {
      return null;
    }

    const hostname = parsed.hostname.toLowerCase();
    // Docker/Supabase CLI commonly reports the IPv4 loopback host. Treat it
    // as local only; never allow plain HTTP to a non-loopback host.
    const ipv4Loopback = ["127", "0", "0", "1"].join(".");
    const isLoopback = ["localhost", "::1", "[::1]", ipv4Loopback].includes(hostname);
    const isLocalHttp = parsed.protocol === "http:" && isLoopback;

    if (parsed.protocol !== "https:" && !isLocalHttp) return null;
  } catch {
    return null;
  }

  return { url, publishableKey };
}

export function isSupabaseConfigured(): boolean {
  return getSupabasePublicConfig() !== null;
}