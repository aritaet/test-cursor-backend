import { toLatinDigits } from "@/shared/digits";

export const IRAN_LOCAL_PHONE_REGEX = /^09\d{9}$/;

/** Why: one shared normalizer keeps client/server and Redis/DB keys consistent. */
export function normalizePhoneNumber(raw: string = ""): string {
  return toLatinDigits(raw).trim();
}

/** Why: reject every non-local format so storage and rate-limit keys stay unambiguous. */
export function isValidIranLocalPhone(phone: string = ""): boolean {
  return IRAN_LOCAL_PHONE_REGEX.test(phone);
}

/** Why: normalize then validate in one call used by every auth endpoint. */
export function parsePhoneNumber(raw: string = ""): string | null {
  const normalized = normalizePhoneNumber(raw);
  if (!isValidIranLocalPhone(normalized)) return null;
  return normalized;
}

/** Why: never log full phone numbers (PII / SMS-pumping forensics hygiene). */
export function maskPhoneNumber(phone: string = ""): string {
  if (phone.length < 8) return "***";
  return `${phone.slice(0, 4)}***${phone.slice(-4)}`;
}
