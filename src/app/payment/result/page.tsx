import { Suspense } from "react";

type ResultQuery = {
  outcome?: string | string[];
  code?: string | string[];
};

/** Why: the query is request data, so the shell can render before the outcome is read. */
export default function PaymentResultPage({
  searchParams,
}: {
  searchParams: Promise<ResultQuery>;
}) {
  return (
    <Suspense fallback={<ResultShell title="در حال بررسی پرداخت" code="" />}>
      <PaymentResultBody searchParams={searchParams} />
    </Suspense>
  );
}

/** Why: ZarinPal sends the browser here, so the page only echoes a stable outcome. */
async function PaymentResultBody({
  searchParams,
}: {
  searchParams: Promise<ResultQuery>;
}) {
  const query = await searchParams;
  const outcome = firstQueryValue(query.outcome);
  const code = safeCode(firstQueryValue(query.code));
  const success = outcome === "success";
  return <ResultShell title={success ? "پرداخت موفق بود" : "پرداخت انجام نشد"} code={code} />;
}

/** Why: success and failure share one layout so the fallback matches the final page. */
function ResultShell({ title = "", code = "" }: { title?: string; code?: string }) {
  return (
    <main lang="fa" dir="rtl" className="flex flex-1 flex-col items-center justify-center gap-3 p-8">
      <h1 className="text-2xl font-semibold">{title}</h1>
      {code ? <p className="text-zinc-600">{code}</p> : null}
    </main>
  );
}

/** Why: search params may be repeated, and only the first value is shown. */
function firstQueryValue(value: string | string[] | undefined = undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

/** Why: the query is reflected only when it is one of our machine codes. */
function safeCode(value: string = ""): string {
  if (!/^[A-Z0-9_]{1,64}$/.test(value)) return "";
  return value;
}
