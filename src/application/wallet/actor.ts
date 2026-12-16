import { paymentError } from "@/domain/wallet/errors";
import { getSession } from "@/application/auth/session-service";

/** Why: the initiator is the session user, never an id from the request body. */
export async function requireInitiator(sessionId: string | null = null, traceId: string = ""): Promise<number> {
  if (!sessionId) throw paymentError({ code: "UNAUTHORIZED", traceId });
  const session = await getSession(sessionId);
  if (!session) throw paymentError({ code: "UNAUTHORIZED", traceId });
  return session.userId;
}
