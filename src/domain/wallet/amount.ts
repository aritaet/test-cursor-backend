import { paymentError } from "@/domain/wallet/errors";

const MIN_AMOUNT_RIAL = BigInt(1000);
const MAX_AMOUNT_RIAL = BigInt(Number.MAX_SAFE_INTEGER);

/** Why: ZarinPal settles integer rials, and the documented floor is 1000. */
export function parseAmountRial(value: unknown = undefined, traceId: string = ""): bigint {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw paymentError({ code: "AMOUNT_INVALID", traceId });
  }
  const amount = BigInt(value);
  if (amount < MIN_AMOUNT_RIAL || amount > MAX_AMOUNT_RIAL) {
    throw paymentError({ code: "AMOUNT_INVALID", traceId });
  }
  return amount;
}
