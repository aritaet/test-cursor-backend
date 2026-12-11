import Link from "next/link";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8">
      <h1 className="text-2xl font-semibold">test-cursor-backend</h1>
      <p className="text-zinc-600">Phone-number authentication API</p>
      <Link className="underline" href="/docs">
        Open Swagger Docs
      </Link>
    </main>
  );
}
