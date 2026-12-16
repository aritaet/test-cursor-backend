import { randomUUID } from "crypto";

import { requireInitiator } from "@/application/wallet/actor";
import { getSessionIdFromCookies } from "@/http/request";
import { createCsrfToken, setCsrfCookie } from "@/http/payment-csrf";
import { jsonPaymentOk, toPaymentResponse } from "@/http/payment-response";

/** Why: the client copies this token into x-csrf-token while the browser stores the cookie. */
export async function GET() {
  const traceId = randomUUID();
  try {
    await requireInitiator(await getSessionIdFromCookies(), traceId);
    const csrfToken = createCsrfToken();
    const response = jsonPaymentOk({ csrfToken }, traceId);
    setCsrfCookie(response, csrfToken);
    return response;
  } catch (error) {
    return toPaymentResponse(error, traceId);
  }
}
