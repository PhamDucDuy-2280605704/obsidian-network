/**
 * Check whether a Supabase Auth ban is still active.
 * Keep the wall-clock read outside React component render code so the
 * React purity lint rule does not flag Date.now() during rendering.
 */
export function isUserBanActive(bannedUntil: string | null | undefined): boolean {
  if (!bannedUntil) return false;

  const expiresAt = Date.parse(bannedUntil);
  return Number.isFinite(expiresAt) && expiresAt > Date.now();
}
