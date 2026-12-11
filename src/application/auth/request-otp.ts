import { env, isProduction } from "@/config/env";
import { AppError } from "@/domain/auth/errors";
import { recordAuthEvent } from "@/application/auth/audit";
import { ensureRedisConnected } from "@/infrastructure/redis/client";
import { redisKeys } from "@/infrastructure/redis/keys";
import { consumeRateLimit } from "@/infrastructure/redis/rate-limit";
import { OTP_CLAIM_COOLDOWN_LUA } from "@/infrastructure/redis/scripts";
import { createSmsService } from "@/infrastructure/sms";
import { generateOtpCode } from "@/shared/otp";
import { parsePhoneNumber } from "@/shared/phone";

type RequestOtpInput = {
  phoneNumber?: string;
  ip?: string;
  userAgent?: string;
};

type RequestOtpResult = {
  cooldownSeconds: number;
  expiresInSeconds: number;
  devCode?: string;
};

/** Why: issue a fresh single-use OTP while enforcing cooldown and SMS-pumping limits. */
export async function requestOtp(input: RequestOtpInput): Promise<RequestOtpResult> {
  const phone = parsePhoneNumber(input.phoneNumber);
  if (!phone) {
    throw new AppError("VALIDATION_ERROR", "شماره موبایل معتبر نیست.", 400);
  }

  const redis = await ensureRedisConnected();
  const ip = input.ip ?? "unknown";

  const phoneHour = await consumeRateLimit(
    redis,
    redisKeys.otpRlPhoneHour(phone),
    env.otpRlPhoneHourMax,
    3600,
  );
  if (!phoneHour.allowed) {
    throw new AppError(
      "RATE_LIMITED",
      "تعداد درخواست کد بیش از حد مجاز است.",
      429,
      {},
      phoneHour.retryAfterSeconds,
    );
  }

  const phoneDay = await consumeRateLimit(
    redis,
    redisKeys.otpRlPhoneDay(phone),
    env.otpRlPhoneDayMax,
    86400,
  );
  if (!phoneDay.allowed) {
    throw new AppError(
      "RATE_LIMITED",
      "تعداد درخواست کد بیش از حد مجاز است.",
      429,
      {},
      phoneDay.retryAfterSeconds,
    );
  }

  const ipHour = await consumeRateLimit(
    redis,
    redisKeys.otpRlIpHour(ip),
    env.otpRlIpHourMax,
    3600,
  );
  if (!ipHour.allowed) {
    throw new AppError(
      "RATE_LIMITED",
      "تعداد درخواست کد بیش از حد مجاز است.",
      429,
      {},
      ipHour.retryAfterSeconds,
    );
  }

  // CAPTCHA hook (optional): plug verification here before claiming cooldown.
  // await assertCaptcha(input.captchaToken)

  const claim = (await redis.eval(
    OTP_CLAIM_COOLDOWN_LUA,
    1,
    redisKeys.otpCooldown(phone),
    String(env.otpResendCooldownSeconds),
  )) as [number, number];

  if (claim[0] === 0) {
    throw new AppError(
      "OTP_COOLDOWN",
      "برای درخواست مجدد کد کمی صبر کنید.",
      429,
      { cooldownSeconds: claim[1] },
      Math.max(1, Number(claim[1]) || env.otpResendCooldownSeconds),
    );
  }

  const code = generateOtpCode();
  const codeKey = redisKeys.otpCode(phone);
  await redis
    .multi()
    .del(codeKey)
    .hset(codeKey, { code, attempts: "0" })
    .expire(codeKey, env.otpTtlSeconds)
    .exec();

  try {
    const sms = createSmsService();
    await sms.sendOtp(phone, code);
  } catch (error) {
    await redis.del(redisKeys.otpCooldown(phone), codeKey);
    console.error("[otp] SMS send failed", error);
    throw new AppError(
      "INTERNAL_ERROR",
      "ارسال کد با مشکل مواجه شد. دوباره تلاش کنید.",
      500,
    );
  }

  await recordAuthEvent({
    type: "OTP_REQUEST",
    phoneNumber: phone,
    ip,
    userAgent: input.userAgent,
  });

  const result: RequestOtpResult = {
    cooldownSeconds: env.otpResendCooldownSeconds,
    expiresInSeconds: env.otpTtlSeconds,
  };

  if (!isProduction() && env.smsDevLog) {
    result.devCode = code;
  }

  return result;
}
