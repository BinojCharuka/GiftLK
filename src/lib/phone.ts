/**
 * Normalizes Sri Lankan (+94 / 0XX / spaced) phone values into canonical digits
 * (typically 9 local significant digits like "771234567") without mutating DB values.
 */
export function normalizeSriLankaPhoneDigits(
  rawPhone?: string | null
): string | null {
  if (!rawPhone) return null;
  let digits = rawPhone.replace(/\D/g, "");
  if (!digits) return null;
  digits = digits.replace(/^0+/, "");
  if (digits.startsWith("94") && digits.length >= 11) {
    digits = digits.slice(2).replace(/^0+/, "");
  }
  if (digits.length < 7 || digits.length > 15) return null;
  return digits;
}

/**
 * Formats a Sri Lankan phone number cleanly for display/submission (e.g. "+94 77 123 4567").
 * Never produces malformed "+94 077..." or "+94 +94..." strings.
 */
export function formatSriLankaPhoneDisplay(rawPhone?: string | null): string {
  const digits = normalizeSriLankaPhoneDigits(rawPhone);
  if (!digits) return "";
  if (digits.length === 9) {
    return `+94 ${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5)}`;
  }
  return `+94 ${digits}`;
}

export function isValidSriLankaPhone(rawPhone?: string | null): boolean {
  const digits = normalizeSriLankaPhoneDigits(rawPhone);
  return Boolean(digits && digits.length >= 9 && digits.length <= 15);
}
