import { paymentError } from "@/domain/wallet/errors";

/** Why: a missing team id means "use my only wallet", while a bad id must fail closed. */
export function parseOptionalTeamId(value: unknown = undefined, traceId: string = ""): number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw paymentError({ code: "TEAM_ID_INVALID", traceId });
  }
  return value;
}

/** Why: query strings arrive as text, so only a positive integer may select a wallet. */
export function parseTeamIdQuery(value: string | null = null, traceId: string = ""): number | undefined {
  if (value === null || value === "") return undefined;
  if (!/^[1-9]\d*$/.test(value)) {
    throw paymentError({ code: "TEAM_ID_INVALID", traceId });
  }
  const teamId = Number(value);
  if (!Number.isSafeInteger(teamId)) {
    throw paymentError({ code: "TEAM_ID_INVALID", traceId });
  }
  return teamId;
}

/** Why: reverse targets one ledger row, never an authority supplied by the client. */
export function parseTransactionId(value: unknown = undefined, traceId: string = ""): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw paymentError({ code: "TRANSACTION_ID_INVALID", traceId });
  }
  return value;
}
