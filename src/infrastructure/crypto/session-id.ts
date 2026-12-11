import { randomBytes } from "node:crypto";

/** Why: 256-bit random session IDs are unguessable cookie identifiers. */
export function createSessionId(): string {
  return randomBytes(32).toString("base64url");
}
