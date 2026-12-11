import { randomInt } from "node:crypto";

import { toLatinDigits } from "@/shared/digits";

export const OTP_CODE_REGEX = /^\d{5}$/;

/** Why: CSPRNG 5-digit codes satisfy the OTP entropy requirement without padding tricks. */
export function generateOtpCode(): string {
  return String(randomInt(0, 100_000)).padStart(5, "0");
}

/** Why: normalize OTP digits the same way as phone input before equality checks. */
export function parseOtpCode(raw: string = ""): string | null {
  const normalized = toLatinDigits(raw).trim();
  if (!OTP_CODE_REGEX.test(normalized)) return null;
  return normalized;
}
