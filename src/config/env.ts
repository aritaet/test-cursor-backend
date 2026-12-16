/** Why: central env parsing keeps TTLs/limits configurable without scattering defaults. */
function intEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const value = Number.parseInt(raw, 10);
  if (Number.isNaN(value)) return fallback;
  return value;
}

function boolEnv(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  return raw === "1" || raw.toLowerCase() === "true";
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  databaseUrl: process.env.DATABASE_URL ?? "",
  redisUrl: process.env.REDIS_URL ?? "redis://localhost:6379",
  appOrigin: process.env.APP_ORIGIN ?? "http://localhost:3000",
  sessionCookieName: process.env.SESSION_COOKIE_NAME ?? "sid",
  sessionSlidingTtlSeconds: intEnv("SESSION_SLIDING_TTL_SECONDS", 30 * 24 * 60 * 60),
  sessionAbsoluteTtlSeconds: intEnv("SESSION_ABSOLUTE_TTL_SECONDS", 90 * 24 * 60 * 60),
  cookieSecure: boolEnv("COOKIE_SECURE", process.env.NODE_ENV === "production"),
  otpTtlSeconds: intEnv("OTP_TTL_SECONDS", 180),
  otpResendCooldownSeconds: intEnv("OTP_RESEND_COOLDOWN_SECONDS", 120),
  otpMaxAttempts: intEnv("OTP_MAX_ATTEMPTS", 3),
  otpRlPhoneHourMax: intEnv("OTP_RL_PHONE_HOUR_MAX", 5),
  otpRlPhoneDayMax: intEnv("OTP_RL_PHONE_DAY_MAX", 10),
  otpRlIpHourMax: intEnv("OTP_RL_IP_HOUR_MAX", 20),
  identifyRlIpMax: intEnv("IDENTIFY_RL_IP_MAX", 30),
  identifyRlIpWindowSeconds: intEnv("IDENTIFY_RL_IP_WINDOW_SECONDS", 600),
  identifyRlPhoneMax: intEnv("IDENTIFY_RL_PHONE_MAX", 10),
  identifyRlPhoneWindowSeconds: intEnv("IDENTIFY_RL_PHONE_WINDOW_SECONDS", 600),
  loginFailMax: intEnv("LOGIN_FAIL_MAX", 5),
  loginFailWindowSeconds: intEnv("LOGIN_FAIL_WINDOW_SECONDS", 900),
  loginRlIpMax: intEnv("LOGIN_RL_IP_MAX", 30),
  loginRlIpWindowSeconds: intEnv("LOGIN_RL_IP_WINDOW_SECONDS", 900),
  passwordResetFlagTtlSeconds: intEnv("PASSWORD_RESET_FLAG_TTL_SECONDS", 600),
  smsProvider: process.env.SMS_PROVIDER ?? "console",
  smsDevLog: boolEnv("SMS_DEV_LOG", false),
  zarinpalMerchantId: process.env.ZARINPAL_MERCHANT_ID ?? "",
  zarinpalSandbox: sandboxFromEnv(),
  paymentCallbackHmacSecret: process.env.PAYMENT_CALLBACK_HMAC_SECRET ?? "",
  paymentCallbackBaseUrl: trimTrailingSlash(process.env.PAYMENT_CALLBACK_BASE_URL ?? ""),
  paymentInitiateRlMax: intEnv("PAYMENT_INITIATE_RL_MAX", 20),
  paymentInitiateRlWindowSeconds: intEnv("PAYMENT_INITIATE_RL_WINDOW_SECONDS", 3600),
  paymentCallbackRlMax: intEnv("PAYMENT_CALLBACK_RL_MAX", 60),
  paymentCallbackRlWindowSeconds: intEnv("PAYMENT_CALLBACK_RL_WINDOW_SECONDS", 60),
  paymentReverseRlMax: intEnv("PAYMENT_REVERSE_RL_MAX", 10),
  paymentReverseRlWindowSeconds: intEnv("PAYMENT_REVERSE_RL_WINDOW_SECONDS", 3600),
  paymentRecoverRlMax: intEnv("PAYMENT_RECOVER_RL_MAX", 10),
  paymentRecoverRlWindowSeconds: intEnv("PAYMENT_RECOVER_RL_WINDOW_SECONDS", 3600),
};

/** Why: a trailing slash would duplicate the path separator on the callback URL. */
function trimTrailingSlash(value: string = ""): string {
  if (value.endsWith("/")) return value.slice(0, -1);
  return value;
}

/** Why: an unset sandbox flag must stay on the test host outside production. */
function sandboxFromEnv(): boolean {
  if ((process.env.NODE_ENV ?? "development") === "production") {
    return process.env.ZARINPAL_SANDBOX === "true";
  }
  return process.env.ZARINPAL_SANDBOX !== "false";
}

/** Why: production must not boot when the gateway host or callback secret is ambiguous. */
function assertProductionPaymentEnv(): void {
  if ((process.env.NODE_ENV ?? "development") !== "production") return;
  const sandbox = process.env.ZARINPAL_SANDBOX;
  const sandboxSet = sandbox === "true" || sandbox === "false";
  const merchantReady = (process.env.ZARINPAL_MERCHANT_ID ?? "").length > 0;
  const secretReady = (process.env.PAYMENT_CALLBACK_HMAC_SECRET ?? "").length >= 32;
  const baseReady = (process.env.PAYMENT_CALLBACK_BASE_URL ?? "").length > 0;
  if (!sandboxSet || !merchantReady || !secretReady || !baseReady) {
    throw new Error("Production payment environment is incomplete");
  }
}

assertProductionPaymentEnv();

export function isProduction(): boolean {
  return env.nodeEnv === "production";
}
