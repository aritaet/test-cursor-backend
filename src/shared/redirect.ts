/** Why: block open redirects; only same-origin relative paths are safe. */
export function sanitizeNextPath(next: string | null | undefined, fallback: string = "/"): string {
  if (!next) return fallback;
  if (!next.startsWith("/")) return fallback;
  if (next.startsWith("//")) return fallback;
  if (next.includes("://")) return fallback;
  return next;
}
