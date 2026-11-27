/**
 * Normalizes Sri Lankan (+94 / 0XX / spaced) phone values into canonical digits
 * (typically 9 local significant digits like "771234567") so formatting
 * variations cannot bypass uniqueness checks or produce malformed "+94 0..." values.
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
 * Generates equivalent stored phone representations (canonical 9-digit, spaced,
 * leading zero, and +94 forms) so lookups match legacy rows without mutating DB records.
 */
export function getPhoneLookupVariants(normalizedPhone: string): string[] {
  const variants = new Set<string>([normalizedPhone]);
  if (normalizedPhone.length === 9) {
    variants.add(
      `${normalizedPhone.slice(0, 2)} ${normalizedPhone.slice(2, 5)} ${normalizedPhone.slice(5)}`
    );
    variants.add(`0${normalizedPhone}`);
    variants.add(`+94${normalizedPhone}`);
    variants.add(`+94 ${normalizedPhone}`);
    variants.add(
      `+94 ${normalizedPhone.slice(0, 2)} ${normalizedPhone.slice(2, 5)} ${normalizedPhone.slice(5)}`
    );
  }
  return Array.from(variants);
}

/**
 * Formats a Sri Lankan phone number cleanly for storage/display (e.g. "+94 77 123 4567").
 * Returns "" if the input contains no valid phone digits.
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
