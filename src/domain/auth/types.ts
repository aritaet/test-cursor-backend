export type IdentifyNextStep = "PASSWORD" | "OTP";

export type OtpPurpose = "LOGIN" | "RESET_PASSWORD";

export type AuthEventType =
  | "IDENTIFY"
  | "OTP_REQUEST"
  | "OTP_VERIFY_SUCCESS"
  | "OTP_VERIFY_FAILURE"
  | "PASSWORD_LOGIN_SUCCESS"
  | "PASSWORD_LOGIN_FAILURE"
  | "PASSWORD_SET"
  | "PASSWORD_RESET"
  | "SESSION_CREATED";

export type SessionRecord = {
  userId: number;
  createdAt: string;
  lastSeenAt: string;
  ip?: string;
  userAgent?: string;
};
