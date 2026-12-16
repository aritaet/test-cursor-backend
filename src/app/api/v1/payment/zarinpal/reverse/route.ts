import { randomUUID } from "crypto";

import { requireInitiator } from "@/application/wallet/actor";
import { reverseGatewayCredit } from "@/application/wallet/reverse-payment";
import { assertContentLength, readPaymentBody } from "@/http/payment-body";
import { assertPaymentCsrf } from "@/http/payment-csrf";
import { getSessionIdFromCookies } from "@/http/request";
import { jsonPaymentOk, toPaymentResponse } from "@/http/payment-response";

/** Why: only the team owner can void a recent gateway credit, and the credit row stays. */
export async function POST(request: Request) {
  const traceId = randomUUID();
  try {
    assertContentLength(request, traceId);
    await assertPaymentCsrf(request, traceId);
    const body = await readPaymentBody(request, traceId);
    const userId = await requireInitiator(await getSessionIdFromCookies(), traceId);
    const result = await reverseGatewayCredit({
      userId,
      transactionId: body.transactionId,
      traceId,
    });
    return jsonPaymentOk(result, traceId);
  } catch (error) {
    return toPaymentResponse(error, traceId);
  }
}
