import { randomBytes } from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { env } from "@/config/env";
import { paymentError } from "@/domain/wallet/errors";
import { assertCsrf } from "@/http/csrf";
import { timingSafeEqualText } from "@/infrastructure/crypto/callback-hmac";

const CSRF_COOKIE = "csrf-token";

/** Why: the browser must echo a server-issued token, not one the client invents alone. */
export function createCsrfToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Why: the double-submit cookie is Strict so another site cannot attach it to a charge. */
export function setCsrfCookie(response: NextResponse, token: string = ""): void {
  response.cookies.set({
    name: CSRF_COOKIE,
    value: token,
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: "strict",
    path: "/",
    maxAge: env.sessionSlidingTtlSeconds,
  });
}

/** Why: state-changing payment routes need both the host origin check and a double-submit token. */
export async function assertPaymentCsrf(request: Request, traceId: string = ""): Promise<void> {
  try {
    assertCsrf(request);
  } catch {
    throw paymentError({ code: "CSRF_INVALID", traceId });
  }
  const jar = await cookies();
  const cookieToken = jar.get(CSRF_COOKIE)?.value ?? "";
  const headerToken = request.headers.get("x-csrf-token") ?? "";
  if (!timingSafeEqualText(cookieToken, headerToken)) {
    throw paymentError({ code: "CSRF_INVALID", traceId });
  }
}
