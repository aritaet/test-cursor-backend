export type PaymentErrorType = "VALIDATION_ERROR" | "DOMAIN_ERROR" | "SYSTEM_ERROR";

export type PaymentCode =
  | "AMOUNT_INVALID"
  | "DESCRIPTION_INVALID"
  | "TEAM_ID_INVALID"
  | "TEAM_ID_REQUIRED"
  | "TRANSACTION_ID_INVALID"
  | "INVALID_JSON"
  | "PAYLOAD_TOO_LARGE"
  | "UNAUTHORIZED"
  | "CSRF_INVALID"
  | "TEAM_FORBIDDEN"
  | "INVALID_CALLBACK_SIGNATURE"
  | "ATTEMPT_NOT_FOUND"
  | "PAYMENT_NOT_VERIFIED"
  | "AMOUNT_MISMATCH"
  | "INSUFFICIENT_BALANCE"
  | "REVERSE_NOT_ALLOWED"
  | "REVERSE_WINDOW_EXPIRED"
  | "ALREADY_REVERSED"
  | "RATE_LIMITED"
  | "GATEWAY_UNAVAILABLE"
  | "GATEWAY_REJECTED"
  | "INTERNAL_ERROR";

type PaymentSpec = {
  type: PaymentErrorType;
  status: number;
  message: string;
};

const PAYMENT_ERRORS: Record<PaymentCode, PaymentSpec> = {
  AMOUNT_INVALID: {
    type: "VALIDATION_ERROR",
    status: 400,
    message: "مبلغ باید عدد صحیح و حداقل ۱۰۰۰ ریال باشد.",
  },
  DESCRIPTION_INVALID: {
    type: "VALIDATION_ERROR",
    status: 400,
    message: "توضیح پرداخت الزامی است و حداکثر ۵۰۰ کاراکتر می‌تواند باشد.",
  },
  TEAM_ID_INVALID: {
    type: "VALIDATION_ERROR",
    status: 400,
    message: "شناسه تیم نامعتبر است.",
  },
  TEAM_ID_REQUIRED: {
    type: "VALIDATION_ERROR",
    status: 400,
    message: "چند کیف‌پول دارید. شناسه تیم را مشخص کنید.",
  },
  TRANSACTION_ID_INVALID: {
    type: "VALIDATION_ERROR",
    status: 400,
    message: "شناسه تراکنش نامعتبر است.",
  },
  INVALID_JSON: {
    type: "VALIDATION_ERROR",
    status: 400,
    message: "بدنه درخواست نامعتبر است.",
  },
  PAYLOAD_TOO_LARGE: {
    type: "VALIDATION_ERROR",
    status: 413,
    message: "حجم درخواست بیش از حد مجاز است.",
  },
  UNAUTHORIZED: {
    type: "DOMAIN_ERROR",
    status: 401,
    message: "برای این کار باید وارد شوید.",
  },
  CSRF_INVALID: {
    type: "DOMAIN_ERROR",
    status: 403,
    message: "درخواست نامعتبر است.",
  },
  TEAM_FORBIDDEN: {
    type: "DOMAIN_ERROR",
    status: 403,
    message: "به این کیف‌پول دسترسی ندارید.",
  },
  INVALID_CALLBACK_SIGNATURE: {
    type: "DOMAIN_ERROR",
    status: 400,
    message: "امضای بازگشت پرداخت نامعتبر است.",
  },
  ATTEMPT_NOT_FOUND: {
    type: "DOMAIN_ERROR",
    status: 404,
    message: "پرداخت پیدا نشد.",
  },
  PAYMENT_NOT_VERIFIED: {
    type: "DOMAIN_ERROR",
    status: 422,
    message: "پرداخت تأیید نشد.",
  },
  AMOUNT_MISMATCH: {
    type: "DOMAIN_ERROR",
    status: 422,
    message: "مبلغ تأییدشده با مبلغ ذخیره‌شده یکی نیست.",
  },
  INSUFFICIENT_BALANCE: {
    type: "DOMAIN_ERROR",
    status: 409,
    message: "موجودی کافی برای برگشت تراکنش نیست. کیف پول را شارژ کنید.",
  },
  REVERSE_NOT_ALLOWED: {
    type: "DOMAIN_ERROR",
    status: 422,
    message: "این تراکنش قابل برگشت نیست.",
  },
  REVERSE_WINDOW_EXPIRED: {
    type: "DOMAIN_ERROR",
    status: 422,
    message: "مهلت برگشت این پرداخت تمام شده است.",
  },
  ALREADY_REVERSED: {
    type: "DOMAIN_ERROR",
    status: 409,
    message: "این پرداخت قبلاً برگشت خورده است.",
  },
  RATE_LIMITED: {
    type: "DOMAIN_ERROR",
    status: 429,
    message: "تعداد درخواست‌ها بیش از حد مجاز است.",
  },
  GATEWAY_UNAVAILABLE: {
    type: "SYSTEM_ERROR",
    status: 503,
    message: "درگاه پرداخت در دسترس نیست. کمی بعد دوباره تلاش کنید.",
  },
  GATEWAY_REJECTED: {
    type: "SYSTEM_ERROR",
    status: 502,
    message: "درگاه پرداخت درخواست را نپذیرفت.",
  },
  INTERNAL_ERROR: {
    type: "SYSTEM_ERROR",
    status: 500,
    message: "خطای داخلی سرور رخ داد.",
  },
};

export class PaymentError extends Error {
  readonly type: PaymentErrorType;
  readonly code: PaymentCode;
  readonly status: number;
  readonly traceId: string;
  readonly retryAfterSeconds: number;

  constructor(
    input: {
      type?: PaymentErrorType;
      code?: PaymentCode;
      message?: string;
      status?: number;
      traceId?: string;
      retryAfterSeconds?: number;
    } = {},
  ) {
    super(input.message ?? "");
    this.name = "PaymentError";
    this.type = input.type ?? "SYSTEM_ERROR";
    this.code = input.code ?? "INTERNAL_ERROR";
    this.status = input.status ?? 500;
    this.traceId = input.traceId ?? "";
    this.retryAfterSeconds = input.retryAfterSeconds ?? 0;
  }
}

/** Why: callers share one catalog so status, type, and Persian copy cannot drift. */
export function paymentError(
  input: {
    code?: PaymentCode;
    traceId?: string;
    message?: string;
    retryAfterSeconds?: number;
  } = {},
): PaymentError {
  const code = input.code ?? "INTERNAL_ERROR";
  const spec = PAYMENT_ERRORS[code];
  return new PaymentError({
    type: spec.type,
    code,
    message: input.message ?? spec.message,
    status: spec.status,
    traceId: input.traceId ?? "",
    retryAfterSeconds: input.retryAfterSeconds ?? 0,
  });
}
