import { NextResponse } from "next/server";

import { env } from "@/config/env";
import { AppError } from "@/domain/auth/errors";

/** Why: uniform JSON errors keep API clients and Swagger docs aligned. */
export function jsonOk<T>(data: T, init: ResponseInit = {}): NextResponse {
  return NextResponse.json(data, { status: 200, ...init });
}

export function jsonError(error: AppError): NextResponse {
  const headers = new Headers();
  if (error.retryAfterSeconds !== undefined) {
    headers.set("Retry-After", String(error.retryAfterSeconds));
  }

  return NextResponse.json(
    {
      error: {
        code: error.code,
        message: error.message,
        details: error.details,
      },
    },
    { status: error.status, headers },
  );
}

export function toErrorResponse(error: unknown): NextResponse {
  if (error instanceof AppError) return jsonError(error);
  console.error("[api]", error);
  return jsonError(
    new AppError("INTERNAL_ERROR", "خطای داخلی سرور رخ داد.", 500),
  );
}

/** Why: HttpOnly Secure SameSite session cookie is the only session identifier exposed to the browser. */
export function setSessionCookie(response: NextResponse, sessionId: string): void {
  response.cookies.set({
    name: env.sessionCookieName,
    value: sessionId,
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: "lax",
    path: "/",
    maxAge: env.sessionSlidingTtlSeconds,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set({
    name: env.sessionCookieName,
    value: "",
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}
