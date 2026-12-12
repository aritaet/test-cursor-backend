import { env } from "@/config/env";
import { AppError } from "@/domain/auth/errors";
import { recordAuthEvent } from "@/application/auth/audit";
import { createSession } from "@/application/auth/session-service";
import {
  dummyPasswordVerify,
  verifyPassword,
} from "@/infrastructure/crypto/password";
import { prisma } from "@/infrastructure/db/prisma";
import { ensureRedisConnected } from "@/infrastructure/redis/client";
import { redisKeys } from "@/infrastructure/redis/keys";
import {
  consumeRateLimit,
  getKeyTtlSeconds,
} from "@/infrastructure/redis/rate-limit";
import { parsePhoneNumber } from "@/shared/phone";

type PasswordLoginInput = {
  phoneNumber?: string;
  password?: string;
  ip?: string;
  userAgent?: string;
};

type PasswordLoginResult = {
  sessionId: string;
  userId: number;
  hasPassword: boolean;
};

const GENERIC_FAILURE = "اطلاعات ورود نادرست است.";

/** Why: password login with timing equalization, lockout, and generic errors. */
export async function passwordLogin(
  input: PasswordLoginInput,
): Promise<PasswordLoginResult> {
  const phone = parsePhoneNumber(input.phoneNumber);
  if (!phone) {
    throw new AppError("VALIDATION_ERROR", "شماره موبایل معتبر نیست.", 400);
  }

  const password = input.password ?? "";
  if (!password) {
    throw new AppError("VALIDATION_ERROR", "رمز عبور الزامی است.", 400);
  }

  const redis = await ensureRedisConnected();
  const ip = input.ip ?? "unknown";

  const ipLimit = await consumeRateLimit(
    redis,
    redisKeys.loginRlIp(ip),
    env.loginRlIpMax,
    env.loginRlIpWindowSeconds,
  );
  if (!ipLimit.allowed) {
    throw new AppError(
      "RATE_LIMITED",
      "تعداد تلاش‌ها بیش از حد مجاز است.",
      429,
      {},
      ipLimit.retryAfterSeconds,
    );
  }

  const failKey = redisKeys.loginFail(phone);
  const failCountRaw = await redis.get(failKey);
  const failCount = failCountRaw ? Number.parseInt(failCountRaw, 10) : 0;
  if (failCount >= env.loginFailMax) {
    const retryAfter = await getKeyTtlSeconds(redis, failKey);
    throw new AppError(
      "RATE_LIMITED",
      "حساب موقتاً قفل شده است. کمی بعد دوباره تلاش کنید.",
      429,
      {},
      retryAfter || env.loginFailWindowSeconds,
    );
  }

  const user = await prisma.user.findUnique({ where: { phoneNumber: phone } });

  if (!user || !user.passwordHash) {
    await dummyPasswordVerify(password);
    await registerFailure(redis, failKey, phone, input);
    throw new AppError("GENERIC_AUTH_FAILURE", GENERIC_FAILURE, 401);
  }

  const ok = await verifyPassword(user.passwordHash, password);
  if (!ok) {
    await registerFailure(redis, failKey, phone, input);
    throw new AppError("GENERIC_AUTH_FAILURE", GENERIC_FAILURE, 401);
  }

  await redis.del(failKey);
  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  const sessionId = await createSession({
    userId: user.id,
    ip,
    userAgent: input.userAgent,
  });

  await recordAuthEvent({
    type: "PASSWORD_LOGIN_SUCCESS",
    phoneNumber: phone,
    userId: user.id,
    ip,
    userAgent: input.userAgent,
  });
  await recordAuthEvent({
    type: "SESSION_CREATED",
    phoneNumber: phone,
    userId: user.id,
    ip,
    userAgent: input.userAgent,
  });

  return {
    sessionId,
    userId: user.id,
    hasPassword: true,
  };
}

async function registerFailure(
  redis: Awaited<ReturnType<typeof ensureRedisConnected>>,
  failKey: string,
  phone: string,
  input: PasswordLoginInput,
): Promise<void> {
  const count = await redis.incr(failKey);
  if (count === 1) {
    await redis.expire(failKey, env.loginFailWindowSeconds);
  }

  await recordAuthEvent({
    type: "PASSWORD_LOGIN_FAILURE",
    phoneNumber: phone,
    ip: input.ip,
    userAgent: input.userAgent,
  });
}
