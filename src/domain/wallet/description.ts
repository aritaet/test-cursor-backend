import { paymentError } from "@/domain/wallet/errors";

/** Why: the gateway rejects an empty description and anything past 500 characters. */
export function parseDescription(value: unknown = undefined, traceId: string = ""): string {
  if (typeof value !== "string") {
    throw paymentError({ code: "DESCRIPTION_INVALID", traceId });
  }
  const description = value.trim();
  if (description.length === 0 || description.length > 500) {
    throw paymentError({ code: "DESCRIPTION_INVALID", traceId });
  }
  return description;
}
