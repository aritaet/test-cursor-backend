import { AppError } from "@/domain/auth/errors";
import { recordAuthEvent } from "@/application/auth/audit";
import {
  consumePasswordResetPermission,
  getSession,
  invalidateOtherSessions,
} from "@/application/auth/session-service";
import { hashPassword } from "@/infrastructure/crypto/password";
import { prisma } from "@/infrastructure/db/prisma";
import { validatePasswordPolicy } from "@/shared/password-policy";

type ResetPasswordInput = {
  sessionId?: string | null;
  password?: string;
  ip?: string;
  userAgent?: string;
};

/** Why: overwrite password only with a one-time reset flag; kill other sessions. */
export async function resetPassword(
  input: ResetPasswordInput,
): Promise<{ ok: true }> {
  const sessionId = input.sessionId;
  if (!sessionId) {
    throw new AppError("UNAUTHORIZED", "نشست معتبر یافت نشد.", 401);
  }

  const session = await getSession(sessionId);
  if (!session) {
    throw new AppError("UNAUTHORIZED", "نشست معتبر یافت نشد.", 401);
  }

  const allowed = await consumePasswordResetPermission(sessionId);
  if (!allowed) {
    throw new AppError(
      "FORBIDDEN",
      "مجوز بازنشانی رمز عبور معتبر نیست یا مصرف شده است.",
      403,
    );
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

  const passwordHash = await hashPassword(input.password ?? "");
  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash,
      passwordSetAt: new Date(),
    },
  });

  await invalidateOtherSessions(user.id, sessionId);

  await recordAuthEvent({
    type: "PASSWORD_RESET",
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
