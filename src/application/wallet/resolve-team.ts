import type { Prisma } from "@prisma/client";

import { paymentError } from "@/domain/wallet/errors";

type TeamStore = Pick<Prisma.TransactionClient, "team" | "teamMember" | "$executeRaw">;

/** Why: one owner wallet is selected or created, and concurrent reads must not create two. */
export async function resolveTeam(
  tx: TeamStore,
  input: { userId?: number; teamId?: number; traceId?: string } = {},
): Promise<number> {
  const userId = input.userId ?? 0;
  const traceId = input.traceId ?? "";
  if (input.teamId !== undefined) {
    const owner = await findActiveOwner(tx, input.teamId, userId);
    if (!owner) throw paymentError({ code: "TEAM_FORBIDDEN", traceId });
    return input.teamId;
  }

  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${userId})`;
  const owned = await tx.teamMember.findMany({
    where: { userId, role: "owner", status: "active", isActive: true },
    orderBy: { id: "asc" },
    select: { teamId: true },
  });
  if (owned.length === 1) return owned[0]?.teamId ?? 0;
  if (owned.length > 1) throw paymentError({ code: "TEAM_ID_REQUIRED", traceId });

  const membership = await tx.teamMember.findFirst({
    where: { userId, status: "active", isActive: true },
    select: { id: true },
  });
  if (membership) throw paymentError({ code: "TEAM_FORBIDDEN", traceId });

  const team = await tx.team.create({ data: {} });
  await tx.teamMember.create({
    data: {
      teamId: team.id,
      userId,
      displayName: "Personal wallet",
      role: "owner",
      status: "active",
      isActive: true,
    },
  });
  return team.id;
}

/** Why: reverse is allowed only for an active owner of the attempt's team. */
export async function assertTeamOwner(
  tx: TeamStore,
  input: { teamId?: number; userId?: number; traceId?: string } = {},
): Promise<void> {
  const owner = await findActiveOwner(tx, input.teamId ?? 0, input.userId ?? 0);
  if (!owner) throw paymentError({ code: "TEAM_FORBIDDEN", traceId: input.traceId ?? "" });
}

/** Why: owner checks share one predicate for charge and reverse. */
async function findActiveOwner(tx: TeamStore, teamId: number = 0, userId: number = 0) {
  return tx.teamMember.findFirst({
    where: { teamId, userId, role: "owner", status: "active", isActive: true },
    select: { id: true },
  });
}
