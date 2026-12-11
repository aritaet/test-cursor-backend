import type { AuthEventType } from "@/domain/auth/types";
import { prisma } from "@/infrastructure/db/prisma";
import { maskPhoneNumber } from "@/shared/phone";

type AuditInput = {
  type: AuthEventType;
  phoneNumber?: string;
  userId?: string | null;
  ip?: string;
  userAgent?: string;
};

/** Why: best-effort auth audit trail without failing the main request path. */
export async function recordAuthEvent(input: AuditInput): Promise<void> {
  try {
    await prisma.authEvent.create({
      data: {
        type: input.type,
        userId: input.userId ?? null,
        maskedPhone: maskPhoneNumber(input.phoneNumber ?? ""),
        ip: input.ip,
        userAgent: input.userAgent,
      },
    });
  } catch (error) {
    console.error("[audit] failed to record event", error);
  }
}
