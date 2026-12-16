import { env } from "@/config/env";
import { authorityAccepted } from "@/domain/wallet/authority";
import { paymentError } from "@/domain/wallet/errors";
import { assertGatewayConfigured } from "@/application/wallet/configured";
import { verifyAndCredit } from "@/application/wallet/credit-attempt";
import { assertPaymentRateLimit } from "@/application/wallet/rate-limit";
import { prisma } from "@/infrastructure/db/prisma";
import { listUnverified } from "@/infrastructure/zarinpal/client";

/** Why: a missed callback is verified through the same lock-and-credit path, not from the list itself. */
export async function recoverUnverifiedPayments(
  input: { userId?: number; traceId?: string } = {},
): Promise<{ recovered: number }> {
  const userId = input.userId ?? 0;
  const traceId = input.traceId ?? "";
  assertGatewayConfigured(traceId);
  await assertPaymentRateLimit({ bucket: "recover", subject: String(userId), traceId });

  const listed = await listUnverified();
  if (listed.networkError || listed.code === null) {
    throw paymentError({ code: "GATEWAY_UNAVAILABLE", traceId });
  }
  if (listed.code !== 100) throw paymentError({ code: "GATEWAY_REJECTED", traceId });

  let recovered = 0;
  for (const item of listed.authorities.slice(0, 100)) {
    if (!authorityAccepted(item.authority, env.zarinpalSandbox)) continue;
    const attempt = await prisma.gatewayAttempt.findFirst({
      where: {
        sessionToken: item.authority,
        amount: item.amount,
        status: "pending",
        type: "zarinpal",
        transactionType: "gateway_credit",
        team: {
          members: {
            some: { userId, role: "owner", status: "active", isActive: true },
          },
        },
      },
      select: { id: true },
    });
    if (!attempt) continue;
    const result = await verifyAndCredit({ authority: item.authority, traceId });
    if (result.outcome === "success") recovered += 1;
  }
  return { recovered };
}
