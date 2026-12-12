/** Why: single OpenAPI document powers Swagger UI and keeps auth contracts explicit. */
export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "API احراز هویت با شماره موبایل",
    version: "1.0.0",
    description:
      "ورود و ثبت‌نام بر اساس شماره موبایل ایرانی (`09XXXXXXXXX`). اول شماره را شناسایی می‌کنید؛ سپس یا با رمز عبور وارد می‌شوید یا با کد یک‌بارمصرف (OTP).",
  },
  servers: [{ url: "/", description: "همین سرور" }],
  tags: [
    {
      name: "Auth",
      description: "APIهای احراز هویت با شماره موبایل، OTP و رمز عبور",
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
  },
} as const;
