import { describe, expect, it } from "vitest";

import { authorityAccepted } from "@/domain/wallet/authority";

describe("authorityAccepted", () => {
  it("requires a sandbox authority to start with S", () => {
    expect(authorityAccepted("S0001", true)).toBe(true);
    expect(authorityAccepted("A0001", true)).toBe(false);
    expect(authorityAccepted("", true)).toBe(false);
  });

  it("rejects a sandbox authority when sandbox is off", () => {
    expect(authorityAccepted("S0001", false)).toBe(false);
    expect(authorityAccepted("A0001", false)).toBe(true);
  });
});
