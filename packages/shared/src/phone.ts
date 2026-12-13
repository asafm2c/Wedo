import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js/min';

// ADR-0004: we validate with the "min" metadata (country code + length + leading digits)
// instead of "max" (exact allocated ranges). "max" rejects real Israeli numbers in ranges
// newer than the bundled metadata (e.g. 050-1xxxxxx), which would silently drop guests.

export type PhoneResult =
  | { valid: true; e164: string; raw: string; type: string | undefined; national: string }
  | { valid: false; raw: string; reason: 'empty' | 'unparseable' | 'invalid' };

/**
 * Normalize a phone number to E.164. Handles Israeli formats such as
 * 050-1234567, 0501234567, +972501234567, 00972501234567, (050) 123 4567.
 */
export function normalizePhone(raw: string, defaultCountry: CountryCode = 'IL'): PhoneResult {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return { valid: false, raw, reason: 'empty' };
  // Convert international "00" prefix to "+" (libphonenumber treats 00 per-country only).
  let cleaned = trimmed.replace(/[‎‏‪-‮]/g, ''); // strip bidi marks from contacts
  cleaned = cleaned.replace(/^\s*00/, '+');
  const parsed = parsePhoneNumberFromString(cleaned, defaultCountry);
  if (!parsed) return { valid: false, raw, reason: 'unparseable' };
  if (!parsed.isValid()) return { valid: false, raw, reason: 'invalid' };
  return {
    valid: true,
    raw,
    e164: parsed.number,
    type: undefined,
    national: parsed.formatNational(),
  };
}

/** Mask a phone for logs: +97250*****67. Never log full numbers. */
export function maskPhone(e164: string): string {
  if (e164.length < 8) return '***';
  return e164.slice(0, 6) + '*'.repeat(e164.length - 8) + e164.slice(-2);
}
