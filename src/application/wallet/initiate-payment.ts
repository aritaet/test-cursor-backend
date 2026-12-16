import { Prisma } from "@prisma/client";

import type { PaymentCode } from "@/domain/wallet/errors";
import { paymentError } from "@/domain/wallet/errors";
import { parseAmountRial } from "@/domain/wallet/amount";
import { authorityAccepted } from "@/domain/wallet/authority";
import { isPendingStatus } from "@/domain/wallet/attempt-status";
import { parseDescription } from "@/domain/wallet/description";
import { parseOptionalTeamId } from "@/domain/wallet/ids";
import { lockAttemptById, markFailedIfPending, type WalletTx } from "@/application/wallet/attempt-lock";
import { assertGatewayConfigured } from "@/application/wallet/configured";
import { assertPaymentRateLimit } from "@/application/wallet/rate-limit";
import { resolveTeam } from "@/application/wallet/resolve-team";
import { env } from "@/config/env";
import { prisma } from "@/infrastructure/db/prisma";
import { createCallbackSalt, signPaymentCallback } from "@/infrastructure/crypto/callback-hmac";
import { createCorrelationKey } from "@/infrastructure/crypto/crockford";
import { requestPayment, type GatewayCallResult } from "@/infrastructure/zarinpal/client";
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

  const prepared = await prisma.$transaction((tx) =>
    prepareAttempt(tx, {
      userId,
      teamId: requestedTeamId,
      amount,
      traceId,
    }),
  );

  const requested = await requestPayment({
    amount,
    description,
    callbackUrl: prepared.callbackUrl,
    mobile: user.phoneNumber,
  });
  const outcome = await storeGatewayRequest({
    attemptId: prepared.attemptId,
    requested,
  });
  if (!outcome.ok) throw paymentError({ code: outcome.code, traceId });
  return { paymentUrl: outcome.paymentUrl };
}

/** Why: the callback signature must be durable before the gateway is asked for an authority. */
async function prepareAttempt(
  tx: WalletTx,
  input: { userId?: number; teamId?: number; amount?: bigint; traceId?: string } = {},
): Promise<{ attemptId: number; callbackUrl: string }> {
  const userId = input.userId ?? 0;
  const amount = input.amount ?? BigInt(0);
  const teamId = await resolveTeam(tx, { userId, teamId: input.teamId, traceId: input.traceId ?? "" });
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
  return { attemptId: created.id, callbackUrl };
}

/** Why: a rejected or duplicate authority is stored as failed and is never left payable. */
async function storeGatewayRequest(
  input: { attemptId?: number; requested?: GatewayCallResult } = {},
): Promise<InitiateResult> {
  const attemptId = input.attemptId ?? 0;
  const requested = input.requested ?? emptyRequested();
  try {
    return await prisma.$transaction((tx) => applyGatewayRequest(tx, { attemptId, requested }));
  } catch (error) {
    await failPendingAttempt(attemptId);
    if (isUniqueConflict(error)) return { ok: false, code: "GATEWAY_REJECTED" };
    throw error;
  }
}

/** Why: the authority is saved only while the attempt is still the pending row we just created. */
async function applyGatewayRequest(
  tx: WalletTx,
  input: { attemptId?: number; requested?: GatewayCallResult } = {},
): Promise<InitiateResult> {
  const requested = input.requested ?? emptyRequested();
  const rows = await lockAttemptById(tx, input.attemptId ?? 0);
  const locked = rows[0];
  if (!locked || rows.length !== 1 || !isPendingStatus(locked.status)) {
    return { ok: false, code: "GATEWAY_REJECTED" };
  }
  const accepted = requested.code === 100 && authorityAccepted(requested.authority, env.zarinpalSandbox);
  if (requested.networkError || requested.code === null || !accepted) {
    if (requested.code === null) await markFailedIfPending(tx, locked, { reason: "unavailable" });
    else await markFailedIfPending(tx, locked, { gatewayCode: requested.code });
    const code: PaymentCode =
      requested.networkError || requested.code === null ? "GATEWAY_UNAVAILABLE" : "GATEWAY_REJECTED";
    return { ok: false, code };
  }
  await tx.gatewayAttempt.update({
    where: { id: locked.id },
    data: {
      sessionToken: requested.authority,
      fee: requested.fee ?? BigInt(0),
      metadata: { gatewayCode: requested.code ?? 100 },
    },
  });
  return { ok: true, paymentUrl: zarinpalStartPayUrl(requested.authority, env.zarinpalSandbox) };
}

/** Why: a crashed save must not leave a payable attempt without an authority. */
async function failPendingAttempt(attemptId: number = 0): Promise<void> {
  await prisma.gatewayAttempt.updateMany({
    where: { id: attemptId, status: "pending" },
    data: { status: "failed", metadata: { reason: "not_stored" } },
  });
}

/** Why: one authority belongs to one attempt, so a duplicate token is a rejection. */
function isUniqueConflict(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

/** Why: a missing gateway payload must take the same path as a transport failure. */
function emptyRequested(): GatewayCallResult {
  return {
    networkError: true,
    code: null,
    authority: "",
    fee: null,
    refId: "",
    cardPan: "",
    cardHash: "",
    amount: null,
    authorities: [],
  };
}
