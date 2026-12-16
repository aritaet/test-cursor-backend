import { randomUUID } from "crypto";

import { requireInitiator } from "@/application/wallet/actor";
import { recoverUnverifiedPayments } from "@/application/wallet/recover-unverified";
import { assertPaymentCsrf } from "@/http/payment-csrf";
import { getSessionIdFromCookies } from "@/http/request";
import { jsonPaymentOk, toPaymentResponse } from "@/http/payment-response";

/** Why: paid attempts that never hit the callback are verified for teams this user owns. */
export async function POST(request: Request) {
  const traceId = randomUUID();
  try {
    await assertPaymentCsrf(request, traceId);
    const userId = await requireInitiator(await getSessionIdFromCookies(), traceId);
    const result = await recoverUnverifiedPayments({ userId, traceId });
    return jsonPaymentOk(result, traceId);
  } catch (error) {
    return toPaymentResponse(error, traceId);
  }
}
