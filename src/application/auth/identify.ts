import { env } from "@/config/env";
import { AppError } from "@/domain/auth/errors";
import type { IdentifyNextStep } from "@/domain/auth/types";
import { recordAuthEvent } from "@/application/auth/audit";
import { prisma } from "@/infrastructure/db/prisma";
import { ensureRedisConnected } from "@/infrastructure/redis/client";
import { redisKeys } from "@/infrastructure/redis/keys";
import { consumeRateLimit } from "@/infrastructure/redis/rate-limit";
import { parsePhoneNumber } from "@/shared/phone";

type IdentifyInput = {
  phoneNumber?: string;
  ip?: string;
  userAgent?: string;
};

type IdentifyResult = {
  nextStep: IdentifyNextStep;
};

/** Why: identifier-first routing without revealing whether the account exists. */
export async function identifyUser(input: IdentifyInput): Promise<IdentifyResult> {
  const phone = parsePhoneNumber(input.phoneNumber);
  if (!phone) {
    throw new AppError("VALIDATION_ERROR", "شماره موبایل معتبر نیست.", 400);
  }

  const redis = await ensureRedisConnected();
  const ipLimit = await consumeRateLimit(
    redis,
    redisKeys.identifyRlIp(input.ip ?? "unknown"),
    env.identifyRlIpMax,
    env.identifyRlIpWindowSeconds,
  );
  if (!ipLimit.allowed) {
    throw new AppError(
      "RATE_LIMITED",
      "تعداد درخواست‌ها بیش از حد مجاز است. کمی بعد دوباره تلاش کنید.",
      429,
      {},
      ipLimit.retryAfterSeconds,
    );
  }

  const phoneLimit = await consumeRateLimit(
    redis,
    redisKeys.identifyRlPhone(phone),
    env.identifyRlPhoneMax,
    env.identifyRlPhoneWindowSeconds,
  );
  if (!phoneLimit.allowed) {
    throw new AppError(
      "RATE_LIMITED",
      "تعداد درخواست‌ها بیش از حد مجاز است. کمی بعد دوباره تلاش کنید.",
      429,
      {},
      phoneLimit.retryAfterSeconds,
    );
  }

  const user = await prisma.user.findUnique({
    where: { phoneNumber: phone },
    select: { id: true, passwordHash: true },
  });

  const nextStep: IdentifyNextStep =
    user?.passwordHash != null ? "PASSWORD" : "OTP";

  await recordAuthEvent({
    type: "IDENTIFY",
    phoneNumber: phone,
    userId: user?.id,
    ip: input.ip,
    userAgent: input.userAgent,
  });

  return { nextStep };
}
