/**
 * Nodemailer can represent accepted recipients as either email strings or
 * address objects. Treat delivery as accepted only when the exact intended
 * recipient appears in the accepted list.
 */
export function hasAcceptedSmtpRecipient(accepted: unknown, expectedEmail: string): boolean {
  const expected = expectedEmail.trim().toLowerCase();
  if (!expected || !Array.isArray(accepted)) return false;

  return accepted.some((recipient: unknown) => {
    let address: unknown;
    if (typeof recipient === "string") {
      address = recipient;
    } else if (recipient !== null && typeof recipient === "object" && "address" in recipient) {
      address = (recipient as { address?: unknown }).address;
    }
    return typeof address === "string" && address.trim().toLowerCase() === expected;
  });
}
