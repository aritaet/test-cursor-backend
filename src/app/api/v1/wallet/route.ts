import { randomUUID } from "crypto";

import { requireInitiator } from "@/application/wallet/actor";
import { getWallet } from "@/application/wallet/get-wallet";
import { parseTeamIdQuery } from "@/domain/wallet/ids";
import { getSessionIdFromCookies } from "@/http/request";
import { jsonPaymentOk, toPaymentResponse } from "@/http/payment-response";

/** Why: the wallet balance is the latest ledger row for the caller's team. */
export async function GET(request: Request) {
  const traceId = randomUUID();
  try {
    const userId = await requireInitiator(await getSessionIdFromCookies(), traceId);
    const teamId = parseTeamIdQuery(new URL(request.url).searchParams.get("teamId"), traceId);
    const wallet = await getWallet({ userId, teamId, traceId });
    return jsonPaymentOk(wallet, traceId);
  } catch (error) {
    return toPaymentResponse(error, traceId);
  }
}
