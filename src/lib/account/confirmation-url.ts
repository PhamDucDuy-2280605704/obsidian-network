import { buildPublicApplicationUrl } from "@/lib/app-url";

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,128}$/;

/**
 * Build the one-time account-deletion confirmation link only from an approved
 * application origin. Production requires HTTPS; plain HTTP is limited to
 * loopback hosts in non-production environments.
 */
export function buildAccountDeletionConfirmationUrl(
  token: string,
  configuredAppUrl: string | undefined,
  nodeEnv: string | undefined,
): string | null {
  if (!TOKEN_PATTERN.test(token)) return null;
  const confirmationUrl = buildPublicApplicationUrl("/confirm-deletion", configuredAppUrl, nodeEnv);
  if (!confirmationUrl) return null;
  const result = new URL(confirmationUrl);
  result.searchParams.set("token", token);
  return result.toString();
}
