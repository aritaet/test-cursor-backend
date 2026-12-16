import { randomUUID } from "crypto";

import { requireInitiator } from "@/application/wallet/actor";
import { initiatePayment } from "@/application/wallet/initiate-payment";
import { assertContentLength, readPaymentBody } from "@/http/payment-body";
import { assertPaymentCsrf } from "@/http/payment-csrf";
import { getSessionIdFromCookies } from "@/http/request";
import { jsonPaymentOk, toPaymentResponse } from "@/http/payment-response";

/** Why: a signed-in user starts a sandbox or live top-up and receives only the StartPay URL. */
export async function POST(request: Request) {
  const traceId = randomUUID();
  try {
    assertContentLength(request, traceId);
    await assertPaymentCsrf(request, traceId);
    const body = await readPaymentBody(request, traceId);
    const userId = await requireInitiator(await getSessionIdFromCookies(), traceId);
    const result = await initiatePayment({
      userId,
      amount: body.amount,
      description: body.description,
      teamId: body.teamId,
      traceId,
    });
    return jsonPaymentOk(result, traceId);
  } catch (error) {
    return toPaymentResponse(error, traceId);
  }
}
