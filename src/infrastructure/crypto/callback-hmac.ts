import { createHmac, randomBytes, timingSafeEqual } from "crypto";

/** Why: the callback salt must be unpredictable so a leaked attempt id cannot forge sig. */
export function createCallbackSalt(): string {
  return randomBytes(32).toString("base64url");
}

/** Why: bind the callback to this attempt so a swapped authority cannot credit another row. */
export function signPaymentCallback(
  input: {
    attemptId?: number;
    amount?: bigint;
    salt?: string;
    secret?: string;
  } = {},
): string {
  const attemptId = input.attemptId ?? 0;
  const amount = input.amount ?? BigInt(0);
  const salt = input.salt ?? "";
  const secret = input.secret ?? "";
  const data = `${attemptId}:${amount.toString()}:${salt}`;
  return createHmac("sha256", secret).update(data).digest("base64url");
}

/** Why: reject mismatched or unequal-length secrets without a byte-wise early exit. */
export function timingSafeEqualText(left: string = "", right: string = ""): boolean {
  const leftBytes = Buffer.from(left);
  const rightBytes = Buffer.from(right);
  if (leftBytes.length === 0 || leftBytes.length !== rightBytes.length) return false;
  return timingSafeEqual(leftBytes, rightBytes);
}
