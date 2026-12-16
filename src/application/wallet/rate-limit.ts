import { env } from "@/config/env";
import { paymentError } from "@/domain/wallet/errors";
import { ensureRedisConnected } from "@/infrastructure/redis/client";
import { redisKeys } from "@/infrastructure/redis/keys";
import { consumeRateLimit } from "@/infrastructure/redis/rate-limit";

type PaymentBucket = "initiate" | "callback" | "reverse" | "recover";

/** Why: initiate, callback, reverse, and recovery each have their own window. */
export async function assertPaymentRateLimit(
  input: { bucket?: PaymentBucket; subject?: string; traceId?: string } = {},
): Promise<void> {
  const bucket = input.bucket ?? "initiate";
  const subject = input.subject ?? "unknown";
  const traceId = input.traceId ?? "";
  const limit = limitFor(bucket);
  const redis = await ensureRedisConnected();
  const result = await consumeRateLimit(
    redis,
    redisKeys.paymentRate(bucket, subject),
    limit.max,
    limit.windowSeconds,
  );
  if (!result.allowed) {
    throw paymentError({
      code: "RATE_LIMITED",
      traceId,
      retryAfterSeconds: result.retryAfterSeconds,
    });
  }
}

/** Why: rate windows stay next to the rest of the env defaults. */
function limitFor(bucket: PaymentBucket = "initiate"): { max: number; windowSeconds: number } {
  if (bucket === "callback") {
    return { max: env.paymentCallbackRlMax, windowSeconds: env.paymentCallbackRlWindowSeconds };
  }
  if (bucket === "reverse") {
    return { max: env.paymentReverseRlMax, windowSeconds: env.paymentReverseRlWindowSeconds };
  }
  if (bucket === "recover") {
    return { max: env.paymentRecoverRlMax, windowSeconds: env.paymentRecoverRlWindowSeconds };
  }
  return { max: env.paymentInitiateRlMax, windowSeconds: env.paymentInitiateRlWindowSeconds };
}
