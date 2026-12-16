import type { Prisma } from "@prisma/client";

import { mergeMetadata } from "@/application/wallet/metadata";

export type WalletTx = Prisma.TransactionClient;

export type LockedAttempt = {
  id: number;
  status: string;
  amount: bigint;
  teamId: number;
  initiatorId: number;
  transactionType: string;
  metadata: Prisma.JsonValue | null;
  referenceId: string | null;
  sessionToken: string | null;
};

type AttemptRow = {
  id: number;
  status: string;
  amount: unknown;
  team_id: number;
  initiator_id: number;
  transaction_type: string;
  metadata: unknown;
  reference_id: string | null;
  session_token: string | null;
};

/** Why: credit locks the attempt for this authority and the stored amount together. */
export async function lockAttemptsForAmount(
  tx: WalletTx,
  input: { authority?: string; amount?: bigint } = {},
): Promise<LockedAttempt[]> {
  const rows = await tx.$queryRaw<AttemptRow[]>`
    SELECT
      id,
      status::text AS status,
      amount,
      team_id,
      initiator_id,
      transaction_type,
      metadata,
      reference_id,
      session_token
    FROM gateway_attempts
    WHERE session_token = ${input.authority ?? ""}
      AND amount = ${input.amount ?? BigInt(0)}
    FOR UPDATE
  `;
  return rows.map(mapAttempt);
}

/** Why: reverse re-checks one attempt while other writers wait. */
export async function lockAttemptById(tx: WalletTx, attemptId: number = 0): Promise<LockedAttempt[]> {
  const rows = await tx.$queryRaw<AttemptRow[]>`
    SELECT
      id,
      status::text AS status,
      amount,
      team_id,
      initiator_id,
      transaction_type,
      metadata,
      reference_id,
      session_token
    FROM gateway_attempts
    WHERE id = ${attemptId}
    FOR UPDATE
  `;
  return rows.map(mapAttempt);
}

/** Why: a cancelled callback may fail only a row that is still pending. */
export async function lockPendingByAuthority(tx: WalletTx, authority: string = ""): Promise<LockedAttempt[]> {
  const rows = await tx.$queryRaw<AttemptRow[]>`
    SELECT
      id,
      status::text AS status,
      amount,
      team_id,
      initiator_id,
      transaction_type,
      metadata,
      reference_id,
      session_token
    FROM gateway_attempts
    WHERE session_token = ${authority}
      AND status = CAST(${"10-pending"} AS "GatewayAttemptStatus")
    FOR UPDATE
  `;
  return rows.map(mapAttempt);
}

export type LedgerSnapshot = {
  available: bigint;
  restricted: bigint;
};

/** Why: the team row serializes the first ledger insert, then the latest row is locked. */
export async function lockTeamLedger(tx: WalletTx, teamId: number = 0): Promise<LedgerSnapshot> {
  await tx.$queryRaw`SELECT id FROM teams WHERE id = ${teamId} FOR UPDATE`;
  const rows = await tx.$queryRaw<Array<{ available_balance_after: unknown; restricted_balance_after: unknown }>>`
    SELECT available_balance_after, restricted_balance_after
    FROM transactions
    WHERE team_id = ${teamId}
    ORDER BY created_at DESC, id DESC
    LIMIT 1
    FOR UPDATE
  `;
  const row = rows[0];
  if (!row) return { available: BigInt(0), restricted: BigInt(0) };
  return {
    available: asBigint(row.available_balance_after),
    restricted: asBigint(row.restricted_balance_after),
  };
}

/** Why: a failed result must not overwrite a payment that already succeeded. */
export async function markFailedIfPending(
  tx: WalletTx,
  locked: LockedAttempt,
  patch: Record<string, string | number | boolean> = {},
): Promise<void> {
  if (locked.status !== "10-pending" && locked.status !== "pending") return;
  await tx.gatewayAttempt.update({
    where: { id: locked.id },
    data: {
      status: "failed",
      metadata: mergeMetadata(locked.metadata, patch),
    },
  });
}

/** Why: raw bigint columns may arrive as bigint or decimal text. */
function asBigint(value: unknown): bigint {
  if (typeof value === "bigint") return value;
  if (typeof value === "number" && Number.isInteger(value)) return BigInt(value);
  if (typeof value === "string" && /^-?\d+$/.test(value)) return BigInt(value);
  return BigInt(0);
}

/** Why: query rows stay in one shape for credit and reverse. */
function mapAttempt(row: AttemptRow): LockedAttempt {
  return {
    id: row.id,
    status: String(row.status),
    amount: asBigint(row.amount),
    teamId: row.team_id,
    initiatorId: row.initiator_id,
    transactionType: row.transaction_type,
    metadata: asMetadata(row.metadata),
    referenceId: row.reference_id,
    sessionToken: row.session_token,
  };
}

/** Why: jsonb may already be an object or a text payload from the driver. */
function asMetadata(value: unknown): Prisma.JsonValue | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as Prisma.JsonValue;
    } catch {
      return null;
    }
  }
  if (typeof value === "object") return value as Prisma.JsonValue;
  return null;
}
