/** Why: single OpenAPI document powers Swagger UI and keeps auth contracts explicit. */
export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "API احراز هویت و پرداخت",
    version: "1.0.0",
    description:
      "ورود و ثبت‌نام بر اساس شماره موبایل ایرانی (`09XXXXXXXXX`). اول شماره را شناسایی می‌کنید؛ سپس یا با رمز عبور وارد می‌شوید یا با کد یک‌بارمصرف (OTP). شارژ کیف‌پول با زرین‌پال روی همین سرور است و موجودی از آخرین ردیف دفترکل خوانده می‌شود.",
  },
  servers: [{ url: "/", description: "همین سرور" }],
  tags: [
    {
      name: "Auth",
      description: "APIهای احراز هویت با شماره موبایل، OTP و رمز عبور",
    },
    {
      name: "Wallet",
      description: "موجودی دفترکل",
    },
    {
      name: "Payment",
      description: "شارژ زرین‌پال، بازگشت درگاه، CSRF و برگشت وجه",
    },
  ],
  components: {
    securitySchemes: {
      sessionCookie: {
        type: "apiKey",
        in: "cookie",
        name: "sid",
        description:
          "کوکی نشست HttpOnly که بعد از ورود موفق یا تأیید OTP تنظیم می‌شود",
      },
      paymentCsrf: {
        type: "apiKey",
        in: "header",
        name: "x-csrf-token",
        description:
          "همان مقدار کوکی csrf-token که از GET /api/v1/payment/csrf گرفته می‌شود",
      },
    },
    schemas: {
      ErrorResponse: {
        type: "object",
        properties: {
          error: {
            type: "object",
            properties: {
              code: { type: "string", description: "کد خطای ماشین‌خوان" },
              message: { type: "string", description: "پیام خطای فارسی" },
              details: {
                type: "object",
                additionalProperties: true,
                description: "جزئیات اختیاری خطا",
              },
            },
            required: ["code", "message"],
          },
        },
        required: ["error"],
      },
      PhoneBody: {
        type: "object",
        required: ["phoneNumber"],
        properties: {
          phoneNumber: {
            type: "string",
            pattern: "^09\\d{9}$",
            example: "09123456789",
            description:
              "شماره موبایل فقط با فرمت ۱۱ رقمی محلی ایران، مثلاً 09123456789",
          },
        },
      },
      PaymentErrorResponse: {
        type: "object",
        required: ["error"],
        properties: {
          error: {
            type: "object",
            required: ["type", "code", "message", "traceId"],
            properties: {
              type: {
                type: "string",
                enum: ["VALIDATION_ERROR", "DOMAIN_ERROR", "SYSTEM_ERROR"],
              },
              code: {
                type: "string",
                enum: [
                  "AMOUNT_INVALID",
                  "DESCRIPTION_INVALID",
                  "TEAM_ID_INVALID",
                  "TEAM_ID_REQUIRED",
                  "TRANSACTION_ID_INVALID",
                  "INVALID_JSON",
                  "PAYLOAD_TOO_LARGE",
                  "UNAUTHORIZED",
                  "CSRF_INVALID",
                  "TEAM_FORBIDDEN",
                  "INVALID_CALLBACK_SIGNATURE",
                  "ATTEMPT_NOT_FOUND",
                  "PAYMENT_NOT_VERIFIED",
                  "AMOUNT_MISMATCH",
                  "INSUFFICIENT_BALANCE",
                  "REVERSE_NOT_ALLOWED",
                  "REVERSE_WINDOW_EXPIRED",
                  "ALREADY_REVERSED",
                  "RATE_LIMITED",
                  "GATEWAY_UNAVAILABLE",
                  "GATEWAY_REJECTED",
                  "INTERNAL_ERROR",
                ],
              },
              message: { type: "string", description: "پیام فارسی" },
              traceId: { type: "string" },
            },
          },
        },
      },
      WalletView: {
        type: "object",
        required: ["teamId", "availableBalance", "restrictedBalance", "transactions"],
        properties: {
          teamId: { type: "integer" },
          availableBalance: { type: "string", description: "ریال، از آخرین ردیف دفترکل", example: "0" },
          restrictedBalance: { type: "string", description: "ریال", example: "0" },
          transactions: {
            type: "array",
            items: { $ref: "#/components/schemas/LedgerRow" },
          },
        },
      },
      LedgerRow: {
        type: "object",
        required: ["id", "type", "amount", "availableBalanceAfter", "restrictedBalanceAfter", "createdAt"],
        properties: {
          id: { type: "integer" },
          type: {
            type: "string",
            description: "این API فقط GatewayCredit و Reverse می‌سازد",
            example: "GatewayCredit",
          },
          amount: { type: "string", description: "ریال؛ برای برگشت منفی است", example: "10000" },
          availableBalanceAfter: { type: "string", example: "10000" },
          restrictedBalanceAfter: { type: "string", example: "0" },
          createdAt: { type: "string", format: "date-time" },
        },
      },
      CsrfTokenResponse: {
        type: "object",
        required: ["csrfToken"],
        properties: {
          csrfToken: {
            type: "string",
            description: "همین مقدار را در هدر x-csrf-token بفرستید. کوکی csrf-token هم ست می‌شود.",
          },
        },
      },
      TopUpRequest: {
        type: "object",
        required: ["amount", "description"],
        properties: {
          amount: { type: "integer", minimum: 1000, description: "ریال", example: 10000 },
          description: { type: "string", minLength: 1, maxLength: 500, example: "شارژ کیف پول" },
          teamId: { type: "integer", minimum: 1, description: "فقط وقتی چند کیف owner دارید" },
        },
      },
      TopUpResponse: {
        type: "object",
        required: ["paymentUrl"],
        properties: {
          paymentUrl: {
            type: "string",
            description: "آدرس StartPay زرین‌پال. مرورگر را به همین آدرس ببرید.",
            example: "https://sandbox.zarinpal.com/pg/StartPay/S0000000000000000000000000000wwOGYpd",
          },
        },
      },
      ReverseRequest: {
        type: "object",
        required: ["transactionId"],
        properties: {
          transactionId: {
            type: "integer",
            minimum: 1,
            description: "شناسه ردیف GatewayCredit در دفترکل",
            example: 1,
          },
        },
      },
      ReverseResponse: {
        type: "object",
        required: ["status"],
        properties: {
          status: {
            type: "string",
            enum: ["reversed", "reverse_pending"],
            description: "reverse_pending یعنی ردیف منفی ثبت شده و درگاه هنوز تأیید نکرده؛ تکرار همین درخواست دوباره درگاه را صدا می‌زند",
          },
        },
      },
      RecoverResponse: {
        type: "object",
        required: ["recovered"],
        properties: {
          recovered: { type: "integer", minimum: 0, description: "تعداد شارژهایی که در این اجرا ثبت شد" },
        },
      },
    },
  },
  paths: {
    "/api/auth/identify": {
      post: {
        tags: ["Auth"],
        summary: "شناسایی شماره و انتخاب مرحله بعدی",
        description:
          "با گرفتن شماره موبایل مشخص می‌کند قدم بعدی چیست:\n\n- `PASSWORD`: کاربر وجود دارد و قبلاً رمز عبور گذاشته → برو به ورود با رمز\n- `OTP`: کاربر جدید است یا هنوز رمز ندارد → برو به ارسال/تأیید کد\n\nوجود یا نبود حساب را جداگانه لو نمی‌دهد؛ فقط مسیر بعدی را برمی‌گرداند.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/PhoneBody" },
            },
          },
        },
        responses: {
          "200": {
            description: "مرحله بعدی احراز هویت",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    nextStep: {
                      type: "string",
                      enum: ["PASSWORD", "OTP"],
                      description: "PASSWORD = ورود با رمز | OTP = ورود/ثبت‌نام با کد",
                    },
                  },
                  required: ["nextStep"],
                },
              },
            },
          },
          "400": {
            description: "شماره موبایل نامعتبر است",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
          "429": {
            description: "تعداد درخواست‌ها بیش از حد مجاز است",
            headers: {
              "Retry-After": {
                schema: { type: "integer" },
                description: "ثانیه‌های باقی‌مانده تا مجاز شدن درخواست بعدی",
              },
            },
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
        },
      },
    },
    "/api/auth/otp/request": {
      post: {
        tags: ["Auth"],
        summary: "درخواست ارسال کد یک‌بارمصرف (OTP)",
        description:
          "یک کد ۵ رقمی می‌سازد، در Redis ذخیره می‌کند و از طریق SMS می‌فرستد.\n\n- کد قبلی همان شماره باطل می‌شود\n- بین دو درخواست، دوره انتظار (cooldown) وجود دارد\n- محدودیت تعداد درخواست روی شماره و IP اعمال می‌شود\n- در محیط توسعه با `SMS_DEV_LOG=true` فیلد `devCode` هم برمی‌گردد",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/PhoneBody" },
            },
          },
        },
        responses: {
          "200": {
            description: "کد ارسال شد",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    cooldownSeconds: {
                      type: "integer",
                      description: "چند ثانیه تا درخواست مجدد مجاز است",
                    },
                    expiresInSeconds: {
                      type: "integer",
                      description: "عمر کد فعلی به ثانیه",
                    },
                    devCode: {
                      type: "string",
                      pattern: "^\\d{5}$",
                      description:
                        "فقط در حالت غیرproduction و وقتی SMS_DEV_LOG روشن باشد",
                    },
                  },
                  required: ["cooldownSeconds", "expiresInSeconds"],
                },
              },
            },
          },
          "400": {
            description: "شماره موبایل نامعتبر است",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
          "429": {
            description: "هنوز در دوره انتظار هستید یا سقف درخواست پر شده",
            headers: {
              "Retry-After": {
                schema: { type: "integer" },
                description: "ثانیه‌های باقی‌مانده",
              },
            },
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
        },
      },
    },
    "/api/auth/otp/verify": {
      post: {
        tags: ["Auth"],
        summary: "تأیید کد OTP و ساخت نشست",
        description:
          "کد ۵ رقمی را بررسی می‌کند و در صورت موفقیت:\n\n- اگر کاربر نباشد، حساب جدید می‌سازد\n- نشست کامل می‌سازد و کوکی `sid` می‌گذارد\n- `hasPassword` می‌گوید آیا کاربر رمز دارد یا نه (برای نمایش صفحه تنظیم رمز)\n\nبرای فراموشی رمز، `purpose` را `RESET_PASSWORD` بگذارید تا مجوز یک‌بارمصرف ریست به نشست وصل شود.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["phoneNumber", "code"],
                properties: {
                  phoneNumber: {
                    type: "string",
                    pattern: "^09\\d{9}$",
                    description: "شماره موبایل ۱۱ رقمی محلی ایران",
                    example: "09123456789",
                  },
                  code: {
                    type: "string",
                    pattern: "^\\d{5}$",
                    description: "کد ۵ رقمی دریافت‌شده",
                    example: "12345",
                  },
                  purpose: {
                    type: "string",
                    enum: ["LOGIN", "RESET_PASSWORD"],
                    default: "LOGIN",
                    description:
                      "LOGIN = ورود/ثبت‌نام عادی | RESET_PASSWORD = فراموشی رمز (مجوز ریست فعال می‌شود)",
                  },
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description: "ورود موفق؛ کوکی sid ست می‌شود",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    hasPassword: {
                      type: "boolean",
                      description: "آیا کاربر از قبل رمز عبور دارد",
                    },
                    isNewUser: {
                      type: "boolean",
                      description: "آیا همین الآن حساب ساخته شد",
                    },
                    userId: {
                      type: "integer",
                      description: "شناسه عددی کاربر",
                    },
                  },
                  required: ["hasPassword", "isNewUser", "userId"],
                },
              },
            },
          },
          "400": {
            description: "کد اشتباه، منقضی یا تعداد تلاش‌ها تمام شده",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
        },
      },
    },
    "/api/auth/password/login": {
      post: {
        tags: ["Auth"],
        summary: "ورود با رمز عبور",
        description:
          "با شماره و رمز عبور وارد می‌شود و کوکی نشست می‌گذارد.\n\n- برای رمز اشتباه، کاربر ناموجود، یا کاربری بدون رمز، همان پیام عمومی برمی‌گردد\n- بعد از ۵ تلاش ناموفق در ۱۵ دقیقه، قفل موقت فعال می‌شود",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["phoneNumber", "password"],
                properties: {
                  phoneNumber: {
                    type: "string",
                    pattern: "^09\\d{9}$",
                    description: "شماره موبایل ۱۱ رقمی محلی ایران",
                    example: "09123456789",
                  },
                  password: {
                    type: "string",
                    minLength: 1,
                    maxLength: 128,
                    description: "رمز عبور کاربر",
                  },
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description: "ورود موفق؛ کوکی sid ست می‌شود",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    hasPassword: {
                      type: "boolean",
                      description: "همیشه true بعد از ورود با رمز",
                    },
                    userId: {
                      type: "integer",
                      description: "شناسه عددی کاربر",
                    },
                  },
                  required: ["hasPassword", "userId"],
                },
              },
            },
          },
          "401": {
            description: "اطلاعات ورود نادرست است (پیام عمومی)",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
          "429": {
            description: "حساب موقتاً قفل شده یا محدودیت IP",
            headers: {
              "Retry-After": {
                schema: { type: "integer" },
                description: "ثانیه‌های باقی‌مانده تا رفع قفل",
              },
            },
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
        },
      },
    },
    "/api/auth/password/set": {
      post: {
        tags: ["Auth"],
        summary: "تنظیم رمز عبور برای اولین بار",
        description:
          "بعد از ورود با OTP، اگر کاربر هنوز رمز نداشته باشد می‌تواند اینجا رمز بگذارد.\n\n- نیاز به نشست معتبر دارد\n- اگر قبلاً رمز داشته باشد، `409` برمی‌گردد و رمز عوض نمی‌شود\n- برای عوض کردن رمز موجود باید از مسیر فراموشی رمز (`/password/reset`) استفاده شود",
        security: [{ sessionCookie: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["password"],
                properties: {
                  password: {
                    type: "string",
                    minLength: 8,
                    maxLength: 128,
                    description:
                      "رمز جدید؛ حداقل ۸ و حداکثر ۱۲۸ کاراکتر؛ رمزهای خیلی رایج رد می‌شوند",
                  },
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description: "رمز با موفقیت تنظیم شد",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: { ok: { type: "boolean", enum: [true] } },
                  required: ["ok"],
                },
              },
            },
          },
          "401": {
            description: "نشست معتبر وجود ندارد",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
          "409": {
            description: "رمز قبلاً تنظیم شده و قابل بازنویسی از این مسیر نیست",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
        },
      },
    },
    "/api/auth/password/reset": {
      post: {
        tags: ["Auth"],
        summary: "بازنشانی رمز عبور (فراموشی رمز)",
        description:
          "رمز فعلی را عوض می‌کند، فقط وقتی:\n\n1. نشست فعال دارید\n2. قبلاً OTP را با `purpose=RESET_PASSWORD` تأیید کرده‌اید (مجوز یک‌بارمصرف)\n\nبعد از موفقیت، نشست فعلی می‌ماند ولی بقیه نشست‌های همان کاربر باطل می‌شوند.",
        security: [{ sessionCookie: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["password"],
                properties: {
                  password: {
                    type: "string",
                    minLength: 8,
                    maxLength: 128,
                    description: "رمز جدید (حداقل ۸ کاراکتر)",
                  },
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description: "رمز با موفقیت عوض شد",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: { ok: { type: "boolean", enum: [true] } },
                  required: ["ok"],
                },
              },
            },
          },
          "401": {
            description: "نشست معتبر وجود ندارد",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
          "403": {
            description: "مجوز بازنشانی وجود ندارد یا قبلاً مصرف شده",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
        },
      },
    },
    "/api/v1/wallet": {
      get: {
        tags: ["Wallet"],
        operationId: "getWallet",
        summary: "موجودی کیف‌پول و ۲۰ ردیف اخیر دفترکل",
        description:
          "کوکی نشست `sid` لازم است. اگر کاربر کیف نداشته باشد یک کیف شخصی ساخته می‌شود. بدون teamId فقط وقتی یک کیف owner دارید کار می‌کند.",
        security: [{ sessionCookie: [] }],
        parameters: [
          {
            name: "teamId",
            in: "query",
            required: false,
            schema: { type: "integer", minimum: 1 },
            description: "الزامی وقتی چند کیف owner دارید",
          },
        ],
        responses: {
          "200": {
            description: "موجودی از آخرین ردیف دفترکل",
            headers: { "x-request-id": { schema: { type: "string" } } },
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/WalletView" } },
            },
          },
          "400": paymentError("TEAM_ID_INVALID یا TEAM_ID_REQUIRED"),
          "401": paymentError("UNAUTHORIZED"),
          "403": paymentError("TEAM_FORBIDDEN"),
          "500": paymentError("INTERNAL_ERROR"),
        },
      },
    },
    "/api/v1/payment/csrf": {
      get: {
        tags: ["Payment"],
        operationId: "issuePaymentCsrf",
        summary: "صدور توکن CSRF",
        description:
          "کوکی `csrf-token` را ست می‌کند و همان مقدار را در بدنه برمی‌گرداند. این مقدار را در Authorize با نام x-csrf-token بگذارید. کوکی نشست لازم است.",
        security: [{ sessionCookie: [] }],
        responses: {
          "200": {
            description: "توکن صادر شد",
            headers: {
              "x-request-id": { schema: { type: "string" } },
              "Set-Cookie": { schema: { type: "string" }, description: "csrf-token; SameSite=Strict" },
            },
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/CsrfTokenResponse" } },
            },
          },
          "401": paymentError("UNAUTHORIZED"),
          "500": paymentError("INTERNAL_ERROR"),
        },
      },
    },
    "/api/v1/payment/zarinpal": {
      post: {
        tags: ["Payment"],
        operationId: "startZarinpalTopUp",
        summary: "شروع شارژ کیف‌پول با زرین‌پال",
        description:
          "مبلغ عدد صحیح ریال و حداقل ۱۰۰۰ است. ارز IRR است. پاسخ فقط آدرس StartPay است. در سندباکس authority با S شروع می‌شود. کوکی نشست و هدر x-csrf-token هر دو لازم‌اند.",
        security: [{ sessionCookie: [], paymentCsrf: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/TopUpRequest" } },
          },
        },
        responses: {
          "200": {
            description: "آدرس پرداخت روی همان میزبان سندباکس یا تولید",
            headers: { "x-request-id": { schema: { type: "string" } } },
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/TopUpResponse" } },
            },
          },
          "400": paymentError("AMOUNT_INVALID، DESCRIPTION_INVALID، TEAM_ID_INVALID، TEAM_ID_REQUIRED یا INVALID_JSON"),
          "401": paymentError("UNAUTHORIZED"),
          "403": paymentError("CSRF_INVALID یا TEAM_FORBIDDEN"),
          "413": paymentError("PAYLOAD_TOO_LARGE"),
          "429": paymentError("RATE_LIMITED", true),
          "500": paymentError("INTERNAL_ERROR"),
          "502": paymentError("GATEWAY_REJECTED"),
          "503": paymentError("GATEWAY_UNAVAILABLE"),
        },
      },
    },
    "/api/v1/payment/callback/zarinpal": {
      get: {
        tags: ["Payment"],
        operationId: "zarinpalCallback",
        summary: "بازگشت مرورگر از زرین‌پال",
        description:
          "بدون نشست و بدون CSRF است. زرین‌پال Authority و Status را به callbackای که sig دارد اضافه می‌کند. Status غیر از OK شارژ نمی‌کند. مرورگر به /payment/result می‌رود. کد خطا در query با نام code است: INVALID_CALLBACK_SIGNATURE، ATTEMPT_NOT_FOUND، PAYMENT_NOT_VERIFIED، AMOUNT_MISMATCH، GATEWAY_UNAVAILABLE، RATE_LIMITED، INTERNAL_ERROR. موفقیت query کد ندارد.",
        parameters: [
          { name: "sig", in: "query", required: true, schema: { type: "string" }, description: "HMAC تلاش پرداخت" },
          { name: "Authority", in: "query", required: true, schema: { type: "string" } },
          {
            name: "Status",
            in: "query",
            required: true,
            schema: { type: "string", enum: ["OK", "NOK"] },
          },
        ],
        responses: {
          "307": {
            description: "ریدایرکت به /payment/result",
            headers: {
              Location: { schema: { type: "string" } },
              "x-request-id": { schema: { type: "string" } },
            },
          },
        },
      },
    },
    "/api/v1/payment/zarinpal/reverse": {
      post: {
        tags: ["Payment"],
        operationId: "reverseZarinpalCredit",
        summary: "برگشت شارژ موفق تا ۳۰ دقیقه",
        description:
          "فقط owner تیم، روی ردیف GatewayCredit موفق که reference_id دارد. ردیف اعتبار حذف نمی‌شود؛ یک ردیف Reverse با مبلغ منفی اضافه می‌شود. اگر درگاه جواب ندهد وضعیت reverse_pending می‌ماند و تکرار درخواست فقط همان void را تمام می‌کند. رد قطعی درگاه قبل از ثبت، دفترکل را برمی‌گرداند.",
        security: [{ sessionCookie: [], paymentCsrf: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/ReverseRequest" } },
          },
        },
        responses: {
          "200": {
            description: "برگشت ثبت شد یا در انتظار پاسخ درگاه ماند",
            headers: { "x-request-id": { schema: { type: "string" } } },
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/ReverseResponse" } },
            },
          },
          "400": paymentError("TRANSACTION_ID_INVALID یا INVALID_JSON"),
          "401": paymentError("UNAUTHORIZED"),
          "403": paymentError("CSRF_INVALID یا TEAM_FORBIDDEN"),
          "404": paymentError("ATTEMPT_NOT_FOUND"),
          "409": paymentError("INSUFFICIENT_BALANCE یا ALREADY_REVERSED"),
          "413": paymentError("PAYLOAD_TOO_LARGE"),
          "422": paymentError("REVERSE_NOT_ALLOWED یا REVERSE_WINDOW_EXPIRED"),
          "429": paymentError("RATE_LIMITED", true),
          "500": paymentError("INTERNAL_ERROR"),
          "502": paymentError("GATEWAY_REJECTED"),
          "503": paymentError("GATEWAY_UNAVAILABLE"),
        },
      },
    },
    "/api/v1/payment/zarinpal/recover": {
      post: {
        tags: ["Payment"],
        operationId: "recoverUnverifiedZarinpalPayments",
        summary: "بازیابی پرداخت‌های verify نشده",
        description:
          "فهرست unVerified زرین‌پال را با attemptهای pending تیم‌هایی که این کاربر owner آن‌هاست و همان مبلغ تطبیق می‌دهد، بعد همان مسیر verify و شارژ را اجرا می‌کند. بدنه ندارد. کوکی نشست و هدر x-csrf-token لازم است.",
        security: [{ sessionCookie: [], paymentCsrf: [] }],
        responses: {
          "200": {
            description: "تعداد شارژهای ثبت‌شده در این اجرا",
            headers: { "x-request-id": { schema: { type: "string" } } },
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/RecoverResponse" } },
            },
          },
          "401": paymentError("UNAUTHORIZED"),
          "403": paymentError("CSRF_INVALID"),
          "429": paymentError("RATE_LIMITED", true),
          "500": paymentError("INTERNAL_ERROR"),
          "502": paymentError("GATEWAY_REJECTED"),
          "503": paymentError("GATEWAY_UNAVAILABLE"),
        },
      },
    },
  },
} as const;

/** Why: wallet routes share one error envelope, so Swagger stays aligned with the handler. */
function paymentError(description: string, retryAfter: boolean = false) {
  return {
    description,
    headers: {
      "x-request-id": { schema: { type: "string" } },
      ...(retryAfter
        ? { "Retry-After": { schema: { type: "integer" }, description: "ثانیه تا درخواست بعدی" } }
        : {}),
    },
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/PaymentErrorResponse" },
      },
    },
  };
}
