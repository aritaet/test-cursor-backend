import { SwaggerClient } from "@/app/docs/swagger-client";

export const metadata = {
  title: "مستندات API",
  description: "Swagger برای احراز هویت و کیف‌پول زرین‌پال",
};

export default function DocsPage() {
  return (
    <main className="min-h-screen bg-white" dir="rtl" lang="fa">
      <div className="border-b px-6 py-4">
        <h1 className="text-xl font-semibold text-zinc-900">
          API احراز هویت و کیف‌پول
        </h1>
        <p className="text-sm text-zinc-600">
          برای Try it out اول وارد شوید تا کوکی نشست فرستاده شود، بعد توکن CSRF را از Authorize بگذارید. مشخصات خام:{" "}
          <a className="underline" href="/api/openapi">
            /api/openapi
          </a>
        </p>
      </div>
      <div dir="ltr">
        <SwaggerClient />
      </div>
    </main>
  );
}
