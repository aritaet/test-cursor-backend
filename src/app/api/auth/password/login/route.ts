import { passwordLogin } from "@/application/auth/password-login";
import { assertCsrf } from "@/http/csrf";
import { getClientIp, getUserAgent, parseJsonBody } from "@/http/request";
import { jsonOk, setSessionCookie, toErrorResponse } from "@/http/response";

export async function POST(request: Request) {
  try {
    assertCsrf(request);
    const body = await parseJsonBody<{
      phoneNumber?: string;
      password?: string;
    }>(request);

    const result = await passwordLogin({
      phoneNumber: body.phoneNumber,
      password: body.password,
      ip: getClientIp(request),
      userAgent: getUserAgent(request),
    });

    const response = jsonOk({
      hasPassword: result.hasPassword,
      userId: result.userId,
    });
    setSessionCookie(response, result.sessionId);
    return response;
  } catch (error) {
    return toErrorResponse(error);
  }
}
