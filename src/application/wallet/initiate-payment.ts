import type { PaymentCode } from "@/domain/wallet/errors";
import { paymentError } from "@/domain/wallet/errors";
import { parseAmountRial } from "@/domain/wallet/amount";
import { authorityAccepted } from "@/domain/wallet/authority";
import { parseDescription } from "@/domain/wallet/description";
import { parseOptionalTeamId } from "@/domain/wallet/ids";
import type { WalletTx } from "@/application/wallet/attempt-lock";
import { assertGatewayConfigured } from "@/application/wallet/configured";
import { assertPaymentRateLimit } from "@/application/wallet/rate-limit";
import { resolveTeam } from "@/application/wallet/resolve-team";
import { env } from "@/config/env";
import { prisma } from "@/infrastructure/db/prisma";
import { createCallbackSalt, signPaymentCallback } from "@/infrastructure/crypto/callback-hmac";
import { createCorrelationKey } from "@/infrastructure/crypto/crockford";
import { requestPayment } from "@/infrastructure/zarinpal/client";
import { zarinpalStartPayUrl } from "@/infrastructure/zarinpal/host";

type InitiateResult =
  | { ok: true; paymentUrl: string }
  | { ok: false; code: PaymentCode };

/** Why: the pending attempt and its HMAC callback exist before the browser is sent to StartPay. */
export async function initiatePayment(
  input: {
    userId?: number;
    amount?: unknown;
    description?: unknown;
    teamId?: unknown;
    traceId?: string;
  } = {},
): Promise<{ paymentUrl: string }> {
  const traceId = input.traceId ?? "";
  const userId = input.userId ?? 0;
  assertGatewayConfigured(traceId);
  const amount = parseAmountRial(input.amount, traceId);
  const description = parseDescription(input.description, traceId);
  const requestedTeamId = parseOptionalTeamId(input.teamId, traceId);
  await assertPaymentRateLimit({ bucket: "initiate", subject: String(userId), traceId });

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { phoneNumber: true },
  });
  if (!user) throw paymentError({ code: "UNAUTHORIZED", traceId });

  const outcome = await prisma.$transaction(
    (tx) =>
      createAttempt(tx, {
        userId,
        teamId: requestedTeamId,
        amount,
        description,
        mobile: user.phoneNumber,
        traceId,
      }),
    { timeout: 20_000, maxWait: 5_000 },
  );

  if (!outcome.ok) throw paymentError({ code: outcome.code, traceId });
  return { paymentUrl: outcome.paymentUrl };
}

/** Why: a rejected gateway call still commits the failed attempt instead of leaving it pending. */
async function createAttempt(
  tx: WalletTx,
  input: {
    userId?: number;
    teamId?: number;
    amount?: bigint;
    description?: string;
    mobile?: string;
    traceId?: string;
  } = {},
): Promise<InitiateResult> {
  const userId = input.userId ?? 0;
  const amount = input.amount ?? BigInt(0);
  const traceId = input.traceId ?? "";
  const teamId = await resolveTeam(tx, { userId, teamId: input.teamId, traceId });
  const salt = createCallbackSalt();
  const created = await tx.gatewayAttempt.create({
    data: {
      merchantCorrelationKey: createCorrelationKey(),
      initiatorId: userId,
      teamId,
      type: "zarinpal",
      transactionType: "gateway_credit",
      status: "pending",
      salt,
      amount,
      fee: BigInt(0),
    },
  });
  const sig = signPaymentCallback({
    attemptId: created.id,
    amount,
    salt,
    secret: env.paymentCallbackHmacSecret,
  });
  const callbackUrl = `${env.paymentCallbackBaseUrl}/api/v1/payment/callback/zarinpal?sig=${encodeURIComponent(sig)}`;
  await tx.gatewayAttempt.update({
    where: { id: created.id },
    data: { callbackUrl },
  });

  const requested = await requestPayment({
    amount,
    description: input.description ?? "",
    callbackUrl,
    mobile: input.mobile ?? "",
  });
  const accepted =
    requested.code === 100 && authorityAccepted(requested.authority, env.zarinpalSandbox);
  if (requested.networkError || requested.code === null || !accepted) {
    await tx.gatewayAttempt.update({
      where: { id: created.id },
      data: {
        status: "failed",
        metadata:
          requested.code === null ? { reason: "unavailable" } : { gatewayCode: requested.code },
      },
    });
    const code: PaymentCode =
      requested.networkError || requested.code === null ? "GATEWAY_UNAVAILABLE" : "GATEWAY_REJECTED";
    return { ok: false, code };
  }

  await tx.gatewayAttempt.update({
    where: { id: created.id },
    data: {
      sessionToken: requested.authority,
      fee: requested.fee ?? BigInt(0),
      metadata: { gatewayCode: requested.code ?? 100 },
    },
  });
  return {
    ok: true,
    paymentUrl: zarinpalStartPayUrl(requested.authority, env.zarinpalSandbox),
  };
}
