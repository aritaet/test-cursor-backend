import { env } from "@/config/env";
import { paymentError } from "@/domain/wallet/errors";

/** Why: refuse gateway calls when sandbox credentials were never set. */
export function assertGatewayConfigured(traceId: string = ""): void {
  const secretReady = env.paymentCallbackHmacSecret.length >= 32;
  const merchantReady = env.zarinpalMerchantId.length > 0;
  const callbackReady = env.paymentCallbackBaseUrl.length > 0;
  if (!secretReady || !merchantReady || !callbackReady) {
    throw paymentError({
      code: "GATEWAY_UNAVAILABLE",
      traceId,
      message: "پیکربندی پرداخت کامل نیست.",
    });
  }
}
