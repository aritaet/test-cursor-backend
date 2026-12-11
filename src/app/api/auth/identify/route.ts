import { identifyUser } from "@/application/auth/identify";
import { assertCsrf } from "@/http/csrf";
import { getClientIp, getUserAgent, parseJsonBody } from "@/http/request";
import { jsonOk, toErrorResponse } from "@/http/response";

export async function POST(request: Request) {
  try {
    assertCsrf(request);
    const body = await parseJsonBody<{ phoneNumber?: string }>(request);
    const result = await identifyUser({
      phoneNumber: body.phoneNumber,
      ip: getClientIp(request),
      userAgent: getUserAgent(request),
    });
    return jsonOk(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
