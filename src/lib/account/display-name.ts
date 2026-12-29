export const DISPLAY_NAME_MAX_CHARACTERS = 80;

export function normalizeDisplayName(value: string): string {
  return value.trim();
}

export function countDisplayNameCharacters(value: string): number {
  return Array.from(value).length;
}

export function limitDisplayName(value: string): string {
  return Array.from(value).slice(0, DISPLAY_NAME_MAX_CHARACTERS).join("");
}

export function isValidDisplayName(value: string): boolean {
  const normalized = normalizeDisplayName(value);
  return normalized.length > 0 && countDisplayNameCharacters(normalized) <= DISPLAY_NAME_MAX_CHARACTERS;
}
