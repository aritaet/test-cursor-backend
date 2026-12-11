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

## SMS provider

`SMS_PROVIDER=console` برای توسعه. برای vendor واقعی، `VendorPlaceholderSmsService` را پیاده‌سازی کنید.
