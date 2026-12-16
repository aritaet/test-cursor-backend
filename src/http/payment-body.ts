import { paymentError, PaymentError } from "@/domain/wallet/errors";

const MAX_BODY_BYTES = 10 * 1024 * 1024;

/** Why: a declared oversized body is rejected before it is buffered. */
export function assertContentLength(request: Request, traceId: string = ""): void {
  const raw = request.headers.get("content-length");
  if (raw === null || raw === "") return;
  const length = Number(raw);
  if (!Number.isInteger(length) || length < 0 || length > MAX_BODY_BYTES) {
    throw paymentError({ code: "PAYLOAD_TOO_LARGE", traceId });
  }
}

/** Why: payment routes accept one JSON object and ignore a client-supplied callback URL. */
export async function readPaymentBody(
  request: Request,
  traceId: string = "",
): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) throw paymentError({ code: "PAYLOAD_TOO_LARGE", traceId });
  if (text.length === 0) return {};
  try {
    const parsed = JSON.parse(text) as unknown;
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      throw paymentError({ code: "INVALID_JSON", traceId });
    }
    return parsed as Record<string, unknown>;
  } catch (error) {
    if (error instanceof PaymentError) throw error;
    throw paymentError({ code: "INVALID_JSON", traceId });
  }
}
