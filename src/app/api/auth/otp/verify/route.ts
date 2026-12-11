import { verifyOtp } from "@/application/auth/verify-otp";
import type { OtpPurpose } from "@/domain/auth/types";
import { assertCsrf } from "@/http/csrf";
import { getClientIp, getUserAgent, parseJsonBody } from "@/http/request";
import { jsonOk, setSessionCookie, toErrorResponse } from "@/http/response";

export async function POST(request: Request) {
  try {
    assertCsrf(request);
    const body = await parseJsonBody<{
      phoneNumber?: string;
      code?: string;
      purpose?: OtpPurpose;
    }>(request);

    const result = await verifyOtp({
      phoneNumber: body.phoneNumber,
      code: body.code,
      purpose: body.purpose,
      ip: getClientIp(request),
      userAgent: getUserAgent(request),
    });

    const response = jsonOk({
      hasPassword: result.hasPassword,
      isNewUser: result.isNewUser,
      userId: result.userId,
    });
    setSessionCookie(response, result.sessionId);
    return response;
  } catch (error) {
    return toErrorResponse(error);
  }
}
