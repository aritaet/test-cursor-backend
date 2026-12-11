import { setPassword } from "@/application/auth/set-password";
import { assertCsrf } from "@/http/csrf";
import {
  getClientIp,
  getSessionIdFromCookies,
  getUserAgent,
  parseJsonBody,
} from "@/http/request";
import { jsonOk, toErrorResponse } from "@/http/response";

export async function POST(request: Request) {
  try {
    assertCsrf(request);
    const body = await parseJsonBody<{ password?: string }>(request);
    const result = await setPassword({
      sessionId: await getSessionIdFromCookies(),
      password: body.password,
      ip: getClientIp(request),
      userAgent: getUserAgent(request),
    });
    return jsonOk(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
