import { AppError } from "@/domain/auth/errors";
import { recordAuthEvent } from "@/application/auth/audit";
import { getSession } from "@/application/auth/session-service";
import { hashPassword } from "@/infrastructure/crypto/password";
import { prisma } from "@/infrastructure/db/prisma";
import { validatePasswordPolicy } from "@/shared/password-policy";

type SetPasswordInput = {
  sessionId?: string | null;
  password?: string;
  ip?: string;
  userAgent?: string;
};

/** Why: first-time password setup only; never overwrites an existing hash. */
export async function setPassword(input: SetPasswordInput): Promise<{ ok: true }> {
  const sessionId = input.sessionId;
  if (!sessionId) {
    throw new AppError("UNAUTHORIZED", "نشست معتبر یافت نشد.", 401);
  }

  const session = await getSession(sessionId);
  if (!session) {
    throw new AppError("UNAUTHORIZED", "نشست معتبر یافت نشد.", 401);
  }

  const policyError = validatePasswordPolicy(input.password ?? "");
  if (policyError) {
    throw new AppError("VALIDATION_ERROR", passwordPolicyMessage(policyError), 400, {
      reason: policyError,
    });
  }

  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user) {
    throw new AppError("UNAUTHORIZED", "نشست معتبر یافت نشد.", 401);
  }

  if (user.passwordHash != null) {
    throw new AppError(
      "CONFLICT",
      "رمز عبور قبلاً تنظیم شده است.",
      409,
    );
  }

  const passwordHash = await hashPassword(input.password ?? "");
  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash,
      passwordSetAt: new Date(),
    },
  });

  await recordAuthEvent({
    type: "PASSWORD_SET",
    phoneNumber: user.phoneNumber,
    userId: user.id,
    ip: input.ip,
    userAgent: input.userAgent,
  });

  return { ok: true };
}

function passwordPolicyMessage(
  reason: "TOO_SHORT" | "TOO_LONG" | "COMMON_PASSWORD",
): string {
  if (reason === "TOO_SHORT") return "رمز عبور باید حداقل ۸ کاراکتر باشد.";
  if (reason === "TOO_LONG") return "رمز عبور بیش از حد طولانی است.";
  return "این رمز عبور بسیار رایج است. رمز دیگری انتخاب کنید.";
}
