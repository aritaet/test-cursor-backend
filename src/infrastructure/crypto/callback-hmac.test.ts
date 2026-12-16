import { createHmac } from "crypto";
import { describe, expect, it } from "vitest";

import { signPaymentCallback, timingSafeEqualText } from "@/infrastructure/crypto/callback-hmac";

const secret = "12345678901234567890123456789012";

describe("signPaymentCallback", () => {
  it("signs attempt id, decimal amount, and salt", () => {
    const sig = signPaymentCallback({ attemptId: 7, amount: BigInt(1500), salt: "salt", secret });
    const expected = createHmac("sha256", secret).update("7:1500:salt").digest("base64url");
    expect(sig).toBe(expected);
    expect(sig).not.toMatch(/[+/=]/);
    expect(timingSafeEqualText(sig, expected)).toBe(true);
  });

  it("rejects a different amount or a different length", () => {
    const sig = signPaymentCallback({ attemptId: 7, amount: BigInt(1500), salt: "salt", secret });
    const other = signPaymentCallback({ attemptId: 7, amount: BigInt(1501), salt: "salt", secret });
    expect(timingSafeEqualText(sig, other)).toBe(false);
    expect(timingSafeEqualText("short", sig)).toBe(false);
    expect(timingSafeEqualText("", sig)).toBe(false);
  });
});
