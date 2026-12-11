import { env } from "@/config/env";
import { AppError } from "@/domain/auth/errors";

/** Why: Origin/Host check + SameSite cookies mitigate CSRF on state-changing auth APIs. */
export function assertCsrf(request: Request): void {
  const origin = request.headers.get("origin");
  if (!origin) {
    // Same-origin navigations may omit Origin; require it for API clients / browsers with CORS.
    const secFetchSite = request.headers.get("sec-fetch-site");
    if (secFetchSite === "same-origin" || secFetchSite === "none") return;
    // Non-browser clients (curl/tests) without Origin are allowed in non-strict mode.
    if (env.nodeEnv !== "production") return;
    throw new AppError("FORBIDDEN", "درخواست نامعتبر است.", 403);
  }

  let expected: URL;
  try {
    expected = new URL(env.appOrigin);
  } catch {
    throw new AppError("INTERNAL_ERROR", "پیکربندی سرور نامعتبر است.", 500);
  }

  let actual: URL;
  try {
    actual = new URL(origin);
  } catch {
    throw new AppError("FORBIDDEN", "درخواست نامعتبر است.", 403);
  }

  if (actual.protocol !== expected.protocol || actual.host !== expected.host) {
    throw new AppError("FORBIDDEN", "درخواست نامعتبر است.", 403);
  }
}
