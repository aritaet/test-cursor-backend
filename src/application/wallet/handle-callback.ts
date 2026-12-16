import { assertGatewayConfigured } from "@/application/wallet/configured";
import { verifyAndCredit, type CreditOutcome } from "@/application/wallet/credit-attempt";
import { lockPendingByAuthority } from "@/application/wallet/attempt-lock";
import { mergeMetadata } from "@/application/wallet/metadata";
import { assertPaymentRateLimit } from "@/application/wallet/rate-limit";
import { env } from "@/config/env";
import { prisma } from "@/infrastructure/db/prisma";
import { signPaymentCallback, timingSafeEqualText } from "@/infrastructure/crypto/callback-hmac";

/** Why: the browser return is unauthenticated, so the HMAC is checked before any verify call. */
export async function handleZarinpalCallback(
  input: {
    sig?: string;
    authority?: string;
    status?: string;
    ip?: string;
    traceId?: string;
  } = {},
): Promise<CreditOutcome> {
  const traceId = input.traceId ?? "";
  const sig = input.sig ?? "";
  const authority = input.authority ?? "";
  const status = input.status ?? "";
  await assertPaymentRateLimit({ bucket: "callback", subject: input.ip ?? "unknown", traceId });
  assertGatewayConfigured(traceId);
  if (authority.length === 0) return { outcome: "failed", code: "ATTEMPT_NOT_FOUND" };

  const attempts = await prisma.gatewayAttempt.findMany({
    where: { sessionToken: authority },
    take: 2,
  });
  if (attempts.length !== 1) return { outcome: "failed", code: "ATTEMPT_NOT_FOUND" };
  const attempt = attempts[0];
  if (!attempt) return { outcome: "failed", code: "ATTEMPT_NOT_FOUND" };

  const expected = signPaymentCallback({
    attemptId: attempt.id,
    amount: attempt.amount,
    salt: attempt.salt ?? "",
    secret: env.paymentCallbackHmacSecret,
  });
  if ((attempt.salt ?? "").length === 0 || !timingSafeEqualText(sig, expected)) {
    return { outcome: "failed", code: "INVALID_CALLBACK_SIGNATURE" };
  }

  if (status !== "OK") {
    await failCancelledAttempt(authority, status);
    return { outcome: "failed", code: "PAYMENT_NOT_VERIFIED" };
  }

  return verifyAndCredit({ authority, traceId });
}

/** Why: NOK means the buyer cancelled, so verify and credit must not run. */
async function failCancelledAttempt(authority: string = "", status: string = ""): Promise<void> {
  const gatewayStatus = status === "NOK" ? "NOK" : "INVALID";
  await prisma.$transaction(async (tx) => {
    const rows = await lockPendingByAuthority(tx, authority);
    const locked = rows[0];
    if (!locked || rows.length !== 1) return;
    await tx.gatewayAttempt.update({
      where: { id: locked.id },
      data: {
        status: "failed",
        metadata: mergeMetadata(locked.metadata, { gatewayStatus }),
      },
    });
  });
}
