import { NextResponse } from "next/server";

import { env } from "@/config/env";
import { PaymentError, paymentError, type PaymentCode } from "@/domain/wallet/errors";

/** Why: payment clients follow the wallet error contract, separate from auth errors. */
export function jsonPaymentError(error: PaymentError): NextResponse {
  const headers = new Headers();
  headers.set("x-request-id", error.traceId);
  if (error.retryAfterSeconds > 0) {
    headers.set("Retry-After", String(error.retryAfterSeconds));
  }
  return NextResponse.json(
    {
      error: {
        type: error.type,
        code: error.code,
        message: error.message,
        traceId: error.traceId,
      },
    },
    { status: error.status, headers },
  );
}

/** Why: successful payment responses carry the same request id as errors. */
export function jsonPaymentOk<T>(data: T, traceId: string = ""): NextResponse {
  const response = NextResponse.json(data);
  response.headers.set("x-request-id", traceId);
  return response;
}

/** Why: unexpected failures stay generic and never include a stack or gateway payload. */
export function toPaymentResponse(error: unknown, traceId: string = ""): NextResponse {
  if (error instanceof PaymentError) return jsonPaymentError(withTrace(error, traceId));
  console.error("[payment]", traceId);
  return jsonPaymentError(paymentError({ code: "INTERNAL_ERROR", traceId }));
}

/** Why: the browser must land on this app after ZarinPal, with a stable code and no card data. */
export function paymentResultRedirect(
  input: { outcome?: "success" | "failed"; code?: string; traceId?: string } = {},
): NextResponse {
  const outcome = input.outcome ?? "failed";
  const traceId = input.traceId ?? "";
  const url = new URL("/payment/result", env.appOrigin);
  url.searchParams.set("outcome", outcome);
  if (input.code) url.searchParams.set("code", input.code);
  const response = NextResponse.redirect(url);
  response.headers.set("x-request-id", traceId);
  return response;
}

/** Why: errors thrown before a trace id exists still return the request's id. */
function withTrace(error: PaymentError, traceId: string = ""): PaymentError {
  if (error.traceId.length > 0) return error;
  return paymentError({
    code: error.code as PaymentCode,
    traceId,
    message: error.message,
    retryAfterSeconds: error.retryAfterSeconds,
  });
}
