import { cookies } from "next/headers";

import { env } from "@/config/env";

/** Why: extract client IP once for rate limits and audit without trusting arbitrary headers blindly. */
export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  return "unknown";
}

export function getUserAgent(request: Request): string {
  return request.headers.get("user-agent") ?? "";
}

export async function getSessionIdFromCookies(): Promise<string | null> {
  const jar = await cookies();
  return jar.get(env.sessionCookieName)?.value ?? null;
}

export async function parseJsonBody<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    return {} as T;
  }
}
