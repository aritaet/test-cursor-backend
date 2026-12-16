import { describe, expect, it } from "vitest";

import { parseAmountRial } from "@/domain/wallet/amount";
import { PaymentError } from "@/domain/wallet/errors";

describe("parseAmountRial", () => {
  it("accepts the documented minimum of 1000 rials", () => {
    expect(parseAmountRial(1000)).toBe(BigInt(1000));
  });

  it("rejects a non-integer or an amount below 1000", () => {
    expect(() => parseAmountRial(999)).toThrow(PaymentError);
    expect(() => parseAmountRial(1000.5)).toThrow(PaymentError);
    expect(() => parseAmountRial("1000")).toThrow(PaymentError);
  });
});
