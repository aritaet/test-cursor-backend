# test-cursor-backend

Backend احراز هویت با شماره موبایل ایرانی (`09XXXXXXXXX`) — OTP + رمز عبور اختیاری.

## Quick start

```bash
cp .env.example .env
docker compose up -d
npm install
npx prisma migrate deploy
npm run dev
```

- Swagger: [http://localhost:3000/docs](http://localhost:3000/docs)
- OpenAPI JSON: [http://localhost:3000/api/openapi](http://localhost:3000/api/openapi)

## Auth endpoints

| Method | Path | توضیح |
|---|---|---|
| POST | `/api/auth/identify` | شناسایی شماره → `PASSWORD` یا `OTP` |
| POST | `/api/auth/otp/request` | ارسال کد یک‌بارمصرف |
| POST | `/api/auth/otp/verify` | تأیید OTP و ساخت نشست |
| POST | `/api/auth/password/login` | ورود با رمز |
| POST | `/api/auth/password/set` | تنظیم رمز برای اولین بار |
| POST | `/api/auth/password/reset` | بازنشانی رمز (فراموشی) |

## Wallet

شارژ کیف‌پول با زرین‌پال. موجودی آخرین `available_balance_after` همان تیم است. تا وقتی `ZARINPAL_SANDBOX=true` باشد درخواست، تأیید، StartPay و برگشت همه به `https://sandbox.zarinpal.com` می‌روند و `ZARINPAL_MERCHANT_ID` یک UUID دلخواه است.

| Method | Path | توضیح |
|---|---|---|
| GET | `/api/v1/wallet` | موجودی و ۲۰ ردیف اخیر |
| GET | `/api/v1/payment/csrf` | کوکی `csrf-token` و همان مقدار در JSON |
| POST | `/api/v1/payment/zarinpal` | شروع شارژ؛ هدر `x-csrf-token` لازم است |
| GET | `/api/v1/payment/callback/zarinpal` | بازگشت زرین‌پال |
| POST | `/api/v1/payment/zarinpal/reverse` | برگشت شارژ تا ۳۰ دقیقه |
| POST | `/api/v1/payment/zarinpal/recover` | verify پرداخت‌های جاافتاده |

مبلغ به ریال و حداقل ۱۰۰۰ است. بعد از ثبت‌نام پذیرنده، مرچنت‌آیدی صادرشده را بگذارید و `ZARINPAL_SANDBOX=false` کنید.

## SMS provider

`SMS_PROVIDER=console` برای توسعه. برای vendor واقعی، `VendorPlaceholderSmsService` را پیاده‌سازی کنید.
