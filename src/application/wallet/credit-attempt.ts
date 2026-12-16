import { Prisma } from "@prisma/client";

import { mergeMetadata } from "@/application/wallet/metadata";
import {
  lockAttemptsForAmount,
  lockAttemptById,
  lockTeamLedger,
  markFailedIfPending,
  type LockedAttempt,
  type WalletTx,
} from "@/application/wallet/attempt-lock";
import { env } from "@/config/env";
import { authorityAccepted } from "@/domain/wallet/authority";
import { isPendingStatus, isSuccessfulStatus } from "@/domain/wallet/attempt-status";
import { cardHashOrNull, maskablePan } from "@/domain/wallet/card";
import { prisma } from "@/infrastructure/db/prisma";
import { verifyPayment, type GatewayCallResult } from "@/infrastructure/zarinpal/client";

export type CreditOutcome = {
  outcome: "success" | "failed";
  code: string;
};

const SUCCESS_CODES = new Set([100, 101]);

/** Why: verify runs before the row lock, then one gateway_credit is inserted. */
export async function verifyAndCredit(
  input: { authority?: string; traceId?: string } = {},
): Promise<CreditOutcome> {
  const authority = input.authority ?? "";
  const attempts = await prisma.gatewayAttempt.findMany({
    where: { sessionToken: authority },
    take: 2,
  });
  if (attempts.length !== 1) return { outcome: "failed", code: "ATTEMPT_NOT_FOUND" };
  const attempt = attempts[0];
  if (!attempt) return { outcome: "failed", code: "ATTEMPT_NOT_FOUND" };

  if (!authorityAccepted(authority, env.zarinpalSandbox)) {
    await failPendingAttempt(attempt.id, { reason: "authority_prefix" });
    return { outcome: "failed", code: "PAYMENT_NOT_VERIFIED" };
  }

  const verified = await verifyPayment({ amount: attempt.amount, authority });
  if (verified.networkError || verified.code === null) {
    return { outcome: "failed", code: "GATEWAY_UNAVAILABLE" };
  }

  return prisma.$transaction((tx) => applyVerifyResult(tx, { authority, amount: attempt.amount, verified }));
}

/** Why: a bad authority prefix must not stay pending and be verified later. */
async function failPendingAttempt(
  attemptId: number = 0,
  patch: Record<string, string | number | boolean> = {},
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const rows = await lockAttemptById(tx, attemptId);
    const locked = rows[0];
    if (!locked) return;
    await markFailedIfPending(tx, locked, patch);
  });
}

/** Why: the locked row is the only amount that may become a ledger credit. */
async function applyVerifyResult(
  tx: WalletTx,
  input: { authority?: string; amount?: bigint; verified?: GatewayCallResult } = {},
): Promise<CreditOutcome> {
  const verified = input.verified ?? emptyVerified();
  const rows = await lockAttemptsForAmount(tx, {
    authority: input.authority ?? "",
    amount: input.amount ?? BigInt(0),
  });
  if (rows.length !== 1) return { outcome: "failed", code: "ATTEMPT_NOT_FOUND" };
  const locked = rows[0];
  if (!locked) return { outcome: "failed", code: "ATTEMPT_NOT_FOUND" };

  const code = verified.code ?? 0;
  const reportedDiffers = verified.amount !== null && verified.amount !== locked.amount;
  if (code === -50 || reportedDiffers) {
    await markFailedIfPending(tx, locked, { gatewayCode: code });
    return { outcome: "failed", code: "AMOUNT_MISMATCH" };
  }

  if (SUCCESS_CODES.has(code)) return creditLocked(tx, locked, verified);

  await markFailedIfPending(tx, locked, { gatewayCode: code });
  return { outcome: "failed", code: "PAYMENT_NOT_VERIFIED" };
}

/** Why: a second callback finds the existing credit and does not add balance again. */
async function creditLocked(
  tx: WalletTx,
  locked: LockedAttempt,
  verified: GatewayCallResult,
): Promise<CreditOutcome> {
  if (locked.transactionType !== "gateway_credit") {
    return { outcome: "failed", code: "PAYMENT_NOT_VERIFIED" };
  }

  const existing = await tx.transaction.findFirst({
    where: { gatewayAttemptId: locked.id, type: "GatewayCredit" },
    select: { id: true },
  });
  if (existing) {
    if (isPendingStatus(locked.status)) await markSuccessful(tx, locked, verified);
    return { outcome: "success", code: "" };
  }

  if (!isPendingStatus(locked.status) && !isSuccessfulStatus(locked.status)) {
    return { outcome: "failed", code: "PAYMENT_NOT_VERIFIED" };
  }

  await markSuccessful(tx, locked, verified);
  const ledger = await lockTeamLedger(tx, locked.teamId);
  try {
    await tx.transaction.create({
      data: {
        initiatorId: locked.initiatorId,
        teamId: locked.teamId,
        gatewayAttemptId: locked.id,
        type: "GatewayCredit",
        amount: locked.amount,
        availableBalanceAfter: ledger.available + locked.amount,
        restrictedBalanceAfter: ledger.restricted,
      },
    });
  } catch (error) {
    if (!isUniqueConflict(error)) throw error;
  }
  return { outcome: "success", code: "" };
}

/** Why: ref_id and the masked card are recorded once verify has succeeded. */
async function markSuccessful(
  tx: WalletTx,
  locked: LockedAttempt,
  verified: GatewayCallResult,
): Promise<void> {
  const maskedPan = maskablePan(verified.cardPan);
  const hashedPan = cardHashOrNull(verified.cardHash);
  await tx.gatewayAttempt.update({
    where: { id: locked.id },
    data: {
      status: "successful",
      referenceId: verified.refId.length > 0 ? verified.refId : undefined,
      maskedPan: maskedPan ?? undefined,
      hashedPan: hashedPan ?? undefined,
      fee: verified.fee ?? undefined,
      metadata: mergeMetadata(locked.metadata, { gatewayCode: verified.code ?? 0 }),
    },
  });
}

/** Why: the unique ledger key is the backstop if two credits pass the existence check. */
function isUniqueConflict(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

/** Why: a missing verify payload must not look like a successful code. */
function emptyVerified(): GatewayCallResult {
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
