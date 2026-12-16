import { env } from "@/config/env";
import { AppError } from "@/domain/auth/errors";
import type { OtpPurpose } from "@/domain/auth/types";
import { recordAuthEvent } from "@/application/auth/audit";
import {
  createSession,
  grantPasswordResetPermission,
} from "@/application/auth/session-service";
import { prisma } from "@/infrastructure/db/prisma";
import { ensureRedisConnected } from "@/infrastructure/redis/client";
import { redisKeys } from "@/infrastructure/redis/keys";
import { OTP_VERIFY_LUA } from "@/infrastructure/redis/scripts";
import { parseOtpCode } from "@/shared/otp";
import { parsePhoneNumber } from "@/shared/phone";

type VerifyOtpInput = {
  phoneNumber?: string;
  code?: string;
  purpose?: OtpPurpose;
  ip?: string;
  userAgent?: string;
};

type VerifyOtpResult = {
  sessionId: string;
  userId: number;
  hasPassword: boolean;
  isNewUser: boolean;
};

/** Why: atomically verify OTP then issue a full session (register-or-login). */
export async function verifyOtp(input: VerifyOtpInput): Promise<VerifyOtpResult> {
  const phone = parsePhoneNumber(input.phoneNumber);
  if (!phone) {
    throw new AppError("VALIDATION_ERROR", "شماره موبایل معتبر نیست.", 400);
  }

  const code = parseOtpCode(input.code);
  if (!code) {
    throw new AppError("VALIDATION_ERROR", "کد تأیید معتبر نیست.", 400);
  }

  const purpose: OtpPurpose =
    input.purpose === "RESET_PASSWORD" ? "RESET_PASSWORD" : "LOGIN";

  const redis = await ensureRedisConnected();
  const evalResult = (await redis.eval(
    OTP_VERIFY_LUA,
    1,
    redisKeys.otpCode(phone),
    code,
    String(env.otpMaxAttempts),
  )) as [number, number];

  const status = Number(evalResult[0]);
  if (status === 0) {
    await recordAuthEvent({
      type: "OTP_VERIFY_FAILURE",
      phoneNumber: phone,
      ip: input.ip,
      userAgent: input.userAgent,
    });
    throw new AppError("OTP_EXPIRED", "کد منقضی شده یا وجود ندارد.", 400);
  }
  if (status === 2) {
    await recordAuthEvent({
      type: "OTP_VERIFY_FAILURE",
      phoneNumber: phone,
      ip: input.ip,
      userAgent: input.userAgent,
    });
    throw new AppError(
      "OTP_INVALID",
      "کد وارد شده نادرست است.",
      400,
      { remainingAttempts: Number(evalResult[1]) },
    );
  }
  if (status === 3) {
    await recordAuthEvent({
      type: "OTP_VERIFY_FAILURE",
      phoneNumber: phone,
      ip: input.ip,
      userAgent: input.userAgent,
    });
    throw new AppError(
      "OTP_EXHAUSTED",
      "تعداد تلاش‌ها تمام شد. کد جدید درخواست کنید.",
      400,
    );
  }

  let isNewUser = false;
  let user = await prisma.user.findUnique({ where: { phoneNumber: phone } });

  if (!user) {
    try {
      user = await prisma.user.create({
        data: {
          phoneNumber: phone,
          lastLoginAt: new Date(),
        },
      });
      isNewUser = true;
    } catch {
      user = await prisma.user.findUnique({ where: { phoneNumber: phone } });
      if (!user) {
        throw new AppError("INTERNAL_ERROR", "ایجاد حساب کاربری ناموفق بود.", 500);
      }
    }
  } else {
    user = await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
  }

  const sessionId = await createSession({
    userId: user.id,
    ip: input.ip,
    userAgent: input.userAgent,
  });

  if (purpose === "RESET_PASSWORD") {
    await grantPasswordResetPermission(sessionId);
  }

  await recordAuthEvent({
    type: "OTP_VERIFY_SUCCESS",
    phoneNumber: phone,
    userId: user.id,
    ip: input.ip,
    userAgent: input.userAgent,
  });
  await recordAuthEvent({
    type: "SESSION_CREATED",
    phoneNumber: phone,
    userId: user.id,
    ip: input.ip,
    userAgent: input.userAgent,
  });

  return {
    sessionId,
    userId: user.id,
    hasPassword: user.passwordHash != null,
    isNewUser,
  };
}
