export type AuthErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "OTP_INVALID"
  | "OTP_EXPIRED"
  | "OTP_EXHAUSTED"
  | "OTP_COOLDOWN"
  | "GENERIC_AUTH_FAILURE"
  | "INTERNAL_ERROR";

export class AppError extends Error {
  constructor(
    public readonly code: AuthErrorCode,
    message: string = "",
    public readonly status: number = 400,
    public readonly details: Record<string, unknown> = {},
    public readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "AppError";
  }
}
