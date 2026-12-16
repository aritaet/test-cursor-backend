import { randomUUID } from "crypto";

import { handleZarinpalCallback } from "@/application/wallet/handle-callback";
import { PaymentError } from "@/domain/wallet/errors";
import { getClientIp } from "@/http/request";
import { paymentResultRedirect } from "@/http/payment-response";

/** Why: ZarinPal returns the browser with Authority and Status, and this route is exempt from CSRF after HMAC. */
export async function GET(request: Request) {
  const traceId = randomUUID();
  const url = new URL(request.url);
  try {
    const outcome = await handleZarinpalCallback({
      sig: url.searchParams.get("sig") ?? "",
      authority: url.searchParams.get("Authority") ?? "",
      status: url.searchParams.get("Status") ?? "",
      ip: getClientIp(request),
      traceId,
    });
    return paymentResultRedirect({
      outcome: outcome.outcome,
      code: outcome.outcome === "success" ? "" : outcome.code,
      traceId,
    });
  } catch (error) {
    const code = error instanceof PaymentError ? error.code : "INTERNAL_ERROR";
    if (!(error instanceof PaymentError)) console.error("[payment]", traceId);
    return paymentResultRedirect({ outcome: "failed", code, traceId });
  }
}
