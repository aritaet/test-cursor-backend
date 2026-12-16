import { Prisma } from "@prisma/client";

import { PaymentError, paymentError } from "@/domain/wallet/errors";
import { isReversePendingStatus, isReversedStatus, isSuccessfulStatus } from "@/domain/wallet/attempt-status";
import { parseTransactionId } from "@/domain/wallet/ids";
import { assertGatewayConfigured } from "@/application/wallet/configured";
import { lockAttemptById, lockTeamLedger, type WalletTx } from "@/application/wallet/attempt-lock";
import { mergeMetadata } from "@/application/wallet/metadata";
import { assertPaymentRateLimit } from "@/application/wallet/rate-limit";
import { assertTeamOwner } from "@/application/wallet/resolve-team";
import { prisma } from "@/infrastructure/db/prisma";
import { reverseOnGateway } from "@/infrastructure/zarinpal/client";

const REVERSE_WINDOW_MS = 30 * 60 * 1000;

/** Why: reverse appends a negative ledger row and voids the authority without deleting the credit. */
export async function reverseGatewayCredit(
  input: { userId?: number; transactionId?: unknown; traceId?: string } = {},
): Promise<{ status: "reversed" | "reverse_pending" }> {
  const traceId = input.traceId ?? "";
  const userId = input.userId ?? 0;
  assertGatewayConfigured(traceId);
  const transactionId = parseTransactionId(input.transactionId, traceId);
  await assertPaymentRateLimit({ bucket: "reverse", subject: String(userId), traceId });

  const credit = await prisma.transaction.findUnique({
    where: { id: transactionId },
    include: { gatewayAttempt: true },
  });
  if (!credit?.gatewayAttempt) throw paymentError({ code: "ATTEMPT_NOT_FOUND", traceId });
  await assertTeamOwner(prisma, { teamId: credit.teamId, userId, traceId });
  assertEligible({
    createdAt: credit.createdAt,
    type: credit.type,
    transactionType: credit.gatewayAttempt.transactionType,
    status: credit.gatewayAttempt.status,
    referenceId: credit.gatewayAttempt.referenceId,
    traceId,
  });

  const attemptId = credit.gatewayAttempt.id;
  const creditCreatedAt = credit.createdAt;
  const status = await reverseLocked({
    attemptId,
    userId,
    creditCreatedAt,
    traceId,
  });
  return { status };
}

/** Why: the ledger debit happens once, and a timed-out void can call the gateway again. */
async function reverseLocked(
  input: { attemptId?: number; userId?: number; creditCreatedAt?: Date; traceId?: string } = {},
): Promise<"reversed" | "reverse_pending"> {
  const traceId = input.traceId ?? "";
  try {
    return await prisma.$transaction(
      (tx) => applyReverse(tx, input),
      { timeout: 20_000, maxWait: 5_000 },
    );
  } catch (error) {
    if (error instanceof PaymentError) throw error;
    if (isUniqueConflict(error)) throw paymentError({ code: "ALREADY_REVERSED", traceId });
    throw error;
  }
}

/** Why: one negative row is inserted, then the authority void is confirmed or left pending. */
async function applyReverse(
  tx: WalletTx,
  input: { attemptId?: number; userId?: number; creditCreatedAt?: Date; traceId?: string } = {},
): Promise<"reversed" | "reverse_pending"> {
  const traceId = input.traceId ?? "";
  const rows = await lockAttemptById(tx, input.attemptId ?? 0);
  const locked = rows[0];
  if (!locked || rows.length !== 1) throw paymentError({ code: "ATTEMPT_NOT_FOUND", traceId });
  if (isReversedStatus(locked.status)) throw paymentError({ code: "ALREADY_REVERSED", traceId });
  if (!locked.referenceId || !locked.sessionToken || locked.transactionType !== "gateway_credit") {
    throw paymentError({ code: "REVERSE_NOT_ALLOWED", traceId });
  }
  const retry = isReversePendingStatus(locked.status);
  if (!retry && !isSuccessfulStatus(locked.status)) {
    throw paymentError({ code: "REVERSE_NOT_ALLOWED", traceId });
  }

  const existingReverse = await tx.transaction.findFirst({
    where: { gatewayAttemptId: locked.id, type: "Reverse" },
    select: { id: true },
  });
  if (existingReverse && !retry) throw paymentError({ code: "ALREADY_REVERSED", traceId });
  if (!existingReverse) {
    const creditCreatedAt = input.creditCreatedAt ?? new Date(0);
    if (Date.now() - creditCreatedAt.getTime() >= REVERSE_WINDOW_MS) {
      throw paymentError({ code: "REVERSE_WINDOW_EXPIRED", traceId });
    }
    const ledger = await lockTeamLedger(tx, locked.teamId);
    if (ledger.available < locked.amount) throw paymentError({ code: "INSUFFICIENT_BALANCE", traceId });
    await tx.transaction.create({
      data: {
        initiatorId: input.userId ?? 0,
        teamId: locked.teamId,
        gatewayAttemptId: locked.id,
        type: "Reverse",
        amount: BigInt(0) - locked.amount,
        availableBalanceAfter: ledger.available - locked.amount,
        restrictedBalanceAfter: ledger.restricted,
      },
    });
  }

  const reversed = await reverseOnGateway({ authority: locked.sessionToken });
  if (reversed.networkError || reversed.code === null) {
    await tx.gatewayAttempt.update({
      where: { id: locked.id },
      data: {
        status: "reverse_pending",
        metadata: mergeMetadata(locked.metadata, { note: "gateway_timeout" }),
      },
    });
    return "reverse_pending";
  }
  if (reversed.code !== 100) throw paymentError({ code: "GATEWAY_REJECTED", traceId });
  await tx.gatewayAttempt.update({
    where: { id: locked.id },
    data: {
      status: "reversed",
      metadata: mergeMetadata(locked.metadata, { gatewayCode: 100 }),
    },
  });
  return "reversed";
}

/** Why: the public checks match the lock-time checks so an obvious reject does not open a void. */
function assertEligible(
  input: {
    createdAt?: Date;
    type?: string;
    transactionType?: string;
    status?: string;
    referenceId?: string | null;
    traceId?: string;
  } = {},
): void {
  const traceId = input.traceId ?? "";
  const status = input.status ?? "";
  if ((input.type ?? "") !== "GatewayCredit" || (input.transactionType ?? "") !== "gateway_credit") {
    throw paymentError({ code: "REVERSE_NOT_ALLOWED", traceId });
  }
  if (isReversedStatus(status)) throw paymentError({ code: "ALREADY_REVERSED", traceId });
  const retry = isReversePendingStatus(status);
  if ((!retry && !isSuccessfulStatus(status)) || !input.referenceId) {
    throw paymentError({ code: "REVERSE_NOT_ALLOWED", traceId });
  }
  const createdAt = input.createdAt ?? new Date(0);
  if (!retry && Date.now() - createdAt.getTime() >= REVERSE_WINDOW_MS) {
    throw paymentError({ code: "REVERSE_WINDOW_EXPIRED", traceId });
  }
}

/** Why: two owners confirming the same void must not insert two negative rows. */
function isUniqueConflict(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}
