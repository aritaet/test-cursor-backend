import type { Prisma } from "@prisma/client";

/** Why: gateway updates must keep keys already stored on the attempt. */
export function mergeMetadata(
  current: Prisma.JsonValue | null = null,
  patch: Record<string, string | number | boolean> = {},
): Prisma.InputJsonValue {
  if (current !== null && typeof current === "object" && !Array.isArray(current)) {
    return { ...current, ...patch };
  }
  return { ...patch };
}
