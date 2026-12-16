import { parseOptionalTeamId } from "@/domain/wallet/ids";
import { resolveTeam } from "@/application/wallet/resolve-team";
import { prisma } from "@/infrastructure/db/prisma";

const RECENT_LIMIT = 20;

/** Why: balance is the latest ledger snapshot, not a mutable counter. */
export async function getWallet(
  input: { userId?: number; teamId?: unknown; traceId?: string } = {},
) {
  const traceId = input.traceId ?? "";
  const userId = input.userId ?? 0;
  const requestedTeamId = parseOptionalTeamId(input.teamId, traceId);
  return prisma.$transaction(async (tx) => {
    const teamId = await resolveTeam(tx, { userId, teamId: requestedTeamId, traceId });
    const latest = await tx.transaction.findFirst({
      where: { teamId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { availableBalanceAfter: true, restrictedBalanceAfter: true },
    });
    const recent = await tx.transaction.findMany({
      where: { teamId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: RECENT_LIMIT,
      select: {
        id: true,
        type: true,
        amount: true,
        availableBalanceAfter: true,
        restrictedBalanceAfter: true,
        createdAt: true,
      },
    });
    return {
      teamId,
      availableBalance: (latest?.availableBalanceAfter ?? BigInt(0)).toString(),
      restrictedBalance: (latest?.restrictedBalanceAfter ?? BigInt(0)).toString(),
      transactions: recent.map((row) => ({
        id: row.id,
        type: row.type,
        amount: row.amount.toString(),
        availableBalanceAfter: row.availableBalanceAfter.toString(),
        restrictedBalanceAfter: row.restrictedBalanceAfter.toString(),
        createdAt: row.createdAt.toISOString(),
      })),
    };
  });
}
